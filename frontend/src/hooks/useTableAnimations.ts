// =====================================================
// useTableAnimations — turns server state changes into table motion:
//   • keeps the last few discarded cards for the pile
//   • flies played cards to the discard pile (from your hand or a seat)
//   • flies face-down cards from the deck to opponents who drew
//   • plays the "your turn" chime
// Used by GamePage and by the dev preview, so both share one code path.
// =====================================================

import { useLayoutEffect, useRef, useState } from 'react';
import { useCardFlight, centerOf, cardSizeIn } from '../components/cardFlight';
import type { FlightPoint } from '../components/cardFlight';
import type { PlayOrigin } from '../components/PlayerHand';
import { discardTilt } from '../theme';
import { feedback } from '../services/feedback';
import type { Card, PublicGameState } from '../types/game';

const DISCARD_HISTORY = 3;

export function useTableAnimations(publicState: PublicGameState | null, myIndex: number) {
  const { fly } = useCardFlight();
  const [discard, setDiscard] = useState<Card[]>([]);
  const [landingCardId, setLandingCardId] = useState<string | null>(null);
  /** The card you just played and where it was on screen, until the server confirms it. */
  const pendingPlayRef = useRef<{ cardId: string; origin?: PlayOrigin } | null>(null);
  const prevStateRef = useRef<PublicGameState | null>(null);

  // Layout effect so a newly played card is hidden before the first paint
  // while its ghost is still flying in.
  useLayoutEffect(() => {
    const prev = prevStateRef.current;
    prevStateRef.current = publicState;
    if (!publicState?.topCard) return;

    // First state we see (page load / reconnect): just lay the card down.
    if (!prev?.topCard) {
      setDiscard([publicState.topCard]);
      return;
    }

    const top = publicState.topCard;

    // --- A card was played ---
    if (top.id !== prev.topCard.id) {
      setDiscard(d => [...d.filter(c => c.id !== top.id), top].slice(-DISCARD_HISTORY));

      const pending = pendingPlayRef.current;
      pendingPlayRef.current = null;

      const discardEl = document.getElementById('discard-pile');
      const to = centerOf(discardEl);
      const size = cardSizeIn(discardEl);

      let from: FlightPoint | null = null;
      if (pending?.cardId === top.id && pending.origin) {
        // Your card: from exactly where it sat in your hand.
        const { point, size: originSize } = pending.origin;
        from = { ...point, scale: (point.scale ?? 1) * (originSize.w / size.w) };
      } else {
        // Someone else's card: from the seat of whoever's turn it was.
        const player = prev.players[prev.currentPlayerIndex];
        const seatId = prev.currentPlayerIndex === myIndex ? 'my-player-area' : `player-avatar-${player?.name}`;
        const seat = centerOf(document.getElementById(seatId));
        if (seat) from = { ...seat, scale: 0.45, rotate: -20 };
      }

      if (from && to) {
        setLandingCardId(top.id);
        fly({
          card: { color: top.color, value: top.value },
          from,
          to: { ...to, rotate: discardTilt(top.id, true) },
          size,
          duration: 0.42,
          onDone: () => {
            setLandingCardId(id => (id === top.id ? null : id));
            feedback('play');
          },
        });
      } else {
        feedback('play');
      }
    }

    // --- Opponents drew cards: face-down cards fly from the deck to their seat ---
    const deckEl = document.getElementById('draw-pile');
    const deck = centerOf(deckEl?.querySelector('.uno-card'));
    let someoneDrew = false;
    publicState.players.forEach((player, i) => {
      if (i === myIndex || !deck) return;
      const before = prev.players[i];
      // Indexes shift when someone leaves; only compare the same person.
      if (!before || before.name !== player.name) return;
      const drawn = (player.cardCount ?? 0) - (before.cardCount ?? 0);
      if (drawn <= 0) return;
      const seat = centerOf(document.getElementById(`player-avatar-${player.name}`));
      if (!seat) return;
      someoneDrew = true;
      const size = cardSizeIn(deckEl);
      for (let k = 0; k < Math.min(drawn, 4); k++) {
        fly({
          card: null,
          from: deck,
          to: { ...seat, scale: 0.35, rotate: 12 },
          size,
          duration: 0.5,
          delay: k * 0.09,
          fadeOut: true,
        });
      }
    });
    if (someoneDrew) feedback('draw', { haptic: false });

    // --- Your turn just started ---
    if (
      publicState.status === 'playing' &&
      publicState.currentPlayerIndex === myIndex &&
      prev.currentPlayerIndex !== myIndex
    ) {
      feedback('turn');
    }
    // Driven by server state only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publicState]);

  return { discard, landingCardId, pendingPlayRef };
}
