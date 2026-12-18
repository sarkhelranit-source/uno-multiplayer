import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import UnoCard from './UnoCard';
import { useCardFlight, centerOf, cardSizeIn } from './cardFlight';
import type { FlightPoint } from './cardFlight';
import { feedback } from '../services/feedback';
import type { Card } from '../types/game';
import './PlayerHand.css';

/** Where a played card was on screen, so it can fly to the discard pile. */
export interface PlayOrigin {
  point: FlightPoint;
  size: { w: number; h: number };
}

interface PlayerHandProps {
  cards: Card[];
  isMyTurn: boolean;
  playableCardIds: string[];
  onPlayCard: (cardId: string, origin?: PlayOrigin) => void;
  /** DOM id of the deck, so drawn cards can fly in from it. */
  deckElementId?: string;
}

// Mouse users get instant click-to-play; touch / coarse-pointer users get the
// safer tap-to-lift + confirm flow. Default to the safe flow when unsure.
const DIRECT_PLAY_QUERY = '(hover: hover) and (pointer: fine)';

function detectDirectPlay(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia(DIRECT_PLAY_QUERY).matches;
}

const MIN_VISIBLE_SLIVER = 24; // px of each card left visible when the hand is crowded
const SELECTED_TRANSFORM = 'translateY(-34px) rotate(0deg) scale(1.1)';

export default function PlayerHand({
  cards,
  isMyTurn,
  playableCardIds,
  onPlayCard,
  deckElementId = 'draw-pile',
}: PlayerHandProps) {
  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [directPlay, setDirectPlay] = useState<boolean>(detectDirectPlay);
  const [arriving, setArriving] = useState<ReadonlySet<string>>(new Set());
  const [cardWidth, setCardWidth] = useState(70);
  const [availableWidth, setAvailableWidth] = useState(0);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef(new Map<string, HTMLDivElement>());
  const seenIds = useRef<Set<string> | null>(null);
  const { fly } = useCardFlight();

  // Latest values for the stable click handler, so each card's onClick keeps a
  // constant identity (letting UnoCard's React.memo hold across re-renders).
  const latest = useRef({ cards, playableCardIds, isMyTurn, selectedCardId, directPlay, onPlayCard });
  latest.current = { cards, playableCardIds, isMyTurn, selectedCardId, directPlay, onPlayCard };

  useEffect(() => {
    const mq = window.matchMedia(DIRECT_PLAY_QUERY);
    const onChange = () => setDirectPlay(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Track the space we have, so the overlap can adapt to the screen.
  useLayoutEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const measure = () => {
      const styles = getComputedStyle(el);
      const padding = parseFloat(styles.paddingLeft) + parseFloat(styles.paddingRight);
      setAvailableWidth(el.clientWidth - padding);
      setCardWidth(cardSizeIn(el).w);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset selection whenever the hand changes or the turn changes.
  useEffect(() => {
    setSelectedCardId(null);
  }, [cards, isMyTurn]);

  // Dismiss the selection when tapping anywhere outside the hand.
  useEffect(() => {
    if (!selectedCardId) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setSelectedCardId(null);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [selectedCardId]);

  /* ---------- Fan geometry ---------- */

  const total = cards.length;
  const naturalStep = cardWidth * 0.72; // comfortable overlap when there's room
  // Reserve extra width for the outer cards, which stick out once rotated.
  const fanReach = cardWidth * 1.35;
  const fitStep = total > 1 && availableWidth > 0 ? (availableWidth - fanReach) / (total - 1) : naturalStep;
  const step = Math.max(MIN_VISIBLE_SLIVER, Math.min(naturalStep, fitStep));
  const overlap = step - cardWidth; // negative margin between cards
  const maxFanAngle = Math.min(total * 2.5, total > 10 ? 22 : 30);

  const angleFor = useCallback(
    (index: number) => (total > 1 ? -maxFanAngle / 2 + (index / (total - 1)) * maxFanAngle : 0),
    [total, maxFanAngle],
  );

  /* ---------- Drawn cards fly in from the deck ---------- */

  useLayoutEffect(() => {
    const ids = cards.map((c) => c.id);
    const previous = seenIds.current;
    seenIds.current = new Set(ids);
    if (previous === null && cards.length === 0) return;

    const fresh = cards.filter((c) => !previous?.has(c.id));
    if (fresh.length === 0) return;

    const from = centerOf(document.getElementById(deckElementId)?.querySelector('.uno-card'));
    if (!from) return;

    // Hide the new cards before paint, then measure their final spots on the
    // next frame (after the fan spacing has settled) and fly them in.
    setArriving((prev) => new Set([...prev, ...fresh.map((c) => c.id)]));

    let started = false;
    const frame = requestAnimationFrame(() => {
      started = true;
      feedback('draw', { haptic: fresh.length < 3 });
      const size = cardSizeIn(wrapperRef.current);
      fresh.forEach((card, i) => {
        const done = () =>
          setArriving((prev) => {
            const next = new Set(prev);
            next.delete(card.id);
            return next;
          });
        const slot = slotRefs.current.get(card.id);
        const to = centerOf(slot);
        if (!to || !slot) {
          done();
          return;
        }
        fly({
          card: { color: card.color, value: card.value },
          from,
          to: { ...to, rotate: Number(slot.dataset.angle ?? 0) },
          size,
          flip: true,
          duration: 0.5,
          delay: Math.min(i, 8) * 0.08,
          onDone: done,
        });
      });
    });
    return () => {
      if (started) return;
      // Cancelled before the flights began (hand changed again, or StrictMode
      // re-running effects): undo, so the next run re-detects these cards.
      cancelAnimationFrame(frame);
      seenIds.current = previous;
      setArriving((prev) => {
        const next = new Set(prev);
        fresh.forEach((c) => next.delete(c.id));
        return next;
      });
    };
    // Only react to the hand itself changing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards]);

  /* ---------- Playing ---------- */

  const play = useCallback(
    (card: Card) => {
      const { cards, selectedCardId, onPlayCard } = latest.current;
      const slot = slotRefs.current.get(card.id);
      const point = centerOf(slot);
      const isSelected = selectedCardId === card.id;
      const index = cards.findIndex((c) => c.id === card.id);
      const total = cards.length;
      const maxFanAngle = Math.min(total * 2.5, total > 10 ? 22 : 30);
      const angle = total > 1 ? -maxFanAngle / 2 + (index / (total - 1)) * maxFanAngle : 0;
      onPlayCard(
        card.id,
        point
          ? {
              point: { ...point, rotate: isSelected ? 0 : angle, scale: isSelected ? 1.1 : 1 },
              size: cardSizeIn(slot),
            }
          : undefined,
      );
    },
    [],
  );

  // Stable across renders (reads live state from `latest`), so UnoCard's memo holds.
  const handleCardClick = useCallback(
    (cardId?: string) => {
      if (!cardId) return;
      const { cards, playableCardIds, isMyTurn, selectedCardId, directPlay } = latest.current;
      const card = cards.find((c) => c.id === cardId);
      if (!card) return;
      const playable = isMyTurn && playableCardIds.includes(cardId);

      // Desktop: instant play for playable cards, no confirm step.
      if (directPlay) {
        if (playable) play(card);
        return;
      }

      // Touch: first tap lifts the card; a second tap on a playable card plays it.
      if (selectedCardId === cardId) {
        if (playable) play(card);
        else setSelectedCardId(null);
      } else {
        setSelectedCardId(cardId);
        feedback('tap', { haptic: true });
      }
    },
    [play],
  );

  return (
    <div className={`player-hand-wrapper ${isMyTurn ? 'my-turn' : 'waiting'}`} ref={wrapperRef}>
      <div className="player-hand">
        <AnimatePresence initial={false}>
          {cards.map((card, index) => {
            const angle = angleFor(index);
            // A card is only playable if it's your turn AND the backend says so.
            const playable = isMyTurn && playableCardIds.includes(card.id);
            const isSelected = selectedCardId === card.id;
            const arcDrop = Math.abs(angle) * 0.45;
            const lift = playable ? 12 : 0;

            return (
              <motion.div
                key={card.id}
                ref={(el: HTMLDivElement | null) => {
                  if (el) slotRefs.current.set(card.id, el);
                  else slotRefs.current.delete(card.id);
                }}
                className={`hand-card-slot ${isSelected ? 'is-selected' : ''}`}
                data-angle={isSelected ? 0 : angle}
                style={{
                  marginLeft: index === 0 ? 0 : overlap,
                  zIndex: isSelected ? 100 : index,
                  visibility: arriving.has(card.id) ? 'hidden' : 'visible',
                  transform: isSelected ? SELECTED_TRANSFORM : `translateY(${arcDrop - lift}px) rotate(${angle}deg)`,
                }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
              >
                {isSelected && playable && !directPlay && (
                  <motion.button
                    type="button"
                    className="play-confirm-pill"
                    initial={{ opacity: 0, y: 6, x: '-50%' }}
                    animate={{ opacity: 1, y: 0, x: '-50%' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      play(card);
                    }}
                  >
                    Play
                  </motion.button>
                )}
                <UnoCard
                  color={card.color}
                  value={card.value}
                  id={card.id}
                  playable={playable}
                  faded={isMyTurn && !playable && !isSelected}
                  waiting={!isMyTurn && !isSelected}
                  selected={isSelected}
                  onClick={handleCardClick}
                />
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
