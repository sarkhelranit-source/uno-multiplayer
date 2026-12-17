// =====================================================
// DevPreview — DEV ONLY (registered in App.tsx behind import.meta.env.DEV).
// Lets you check the visuals on a phone without the backend:
//   /dev/cards  every card face, in every state
//   /dev/table  the game table with mock state, plays, draws and flights
// =====================================================

import { useMemo, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import UnoCard from '../components/UnoCard';
import PlayerHand from '../components/PlayerHand';
import type { PlayOrigin } from '../components/PlayerHand';
import OpponentArc from '../components/OpponentArc';
import type { Opponent } from '../components/OpponentArc';
import TableCenter from '../components/TableCenter';
import ColorPicker from '../components/ColorPicker';
import { useTableAnimations } from '../hooks/useTableAnimations';
import { toggleMuted, useMuted } from '../services/feedback';
import type { Card, CardColor, CardValue, PublicGameState } from '../types/game';
import './GamePage.css';
import './DevPreview.css';

const COLORS: Exclude<CardColor, 'wild'>[] = ['red', 'blue', 'green', 'yellow'];
const VALUES: CardValue[] = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'];
const NAMES = ['You', 'Maya', 'Leo', 'Priya', 'Sam', 'Noor', 'Kai', 'Zoe'];

let uid = 0;
function randomCard(): Card {
  const r = Math.random();
  uid += 1;
  if (r < 0.08) return { id: `c${uid}`, color: 'wild', value: Math.random() < 0.5 ? 'wild' : 'wild4' };
  return {
    id: `c${uid}`,
    color: COLORS[Math.floor(Math.random() * 4)],
    value: VALUES[Math.floor(Math.random() * VALUES.length)],
  };
}

/* ---------- /dev/cards ---------- */

function CardsGallery() {
  const faces: Array<{ color: CardColor; value: string }> = [
    ...COLORS.flatMap((color) => VALUES.map((value) => ({ color, value }))),
    { color: 'wild', value: 'wild' },
    { color: 'wild', value: 'wild4' },
  ];
  return (
    <div className="dev-page">
      <DevNav />
      <h2>States</h2>
      <div className="dev-row">
        <figure><UnoCard color="red" value="7" /><figcaption>normal</figcaption></figure>
        <figure><UnoCard color="red" value="7" playable onClick={() => {}} /><figcaption>playable</figcaption></figure>
        <figure><UnoCard color="red" value="7" faded onClick={() => {}} /><figcaption>faded (your turn)</figcaption></figure>
        <figure><UnoCard color="red" value="7" waiting onClick={() => {}} /><figcaption>waiting (their turn)</figcaption></figure>
        <figure><UnoCard color="red" value="7" selected playable onClick={() => {}} /><figcaption>selected</figcaption></figure>
        <figure><UnoCard color="red" value="" faceDown /><figcaption>back</figcaption></figure>
      </div>
      <h2>All faces</h2>
      <div className="dev-grid">
        {faces.map((f) => (
          <UnoCard key={`${f.color}-${f.value}`} color={f.color} value={f.value} />
        ))}
      </div>
    </div>
  );
}

/* ---------- /dev/table ---------- */

function makeState(playerCount: number, top: Card, current: number, counts: number[], direction: 1 | -1): PublicGameState {
  return {
    roomId: 'DEMO',
    status: 'playing',
    currentPlayerIndex: current,
    direction,
    currentColor: top.color === 'wild' ? 'blue' : top.color,
    topCard: top,
    drawPileCount: 64,
    pendingDrawCount: 0,
    turnStartedAt: Date.now(),
    players: NAMES.slice(0, playerCount).map((name, i) => ({
      name,
      isHost: i === 0,
      isDisconnected: false,
      cardCount: counts[i] ?? 7,
      hasCalledUno: (counts[i] ?? 7) === 1,
    })),
  };
}

function TableDemo() {
  const muted = useMuted();
  const [playerCount, setPlayerCount] = useState(5);
  const [hand, setHand] = useState<Card[]>(() => Array.from({ length: 7 }, randomCard));
  const [counts, setCounts] = useState<number[]>(() => Array(8).fill(7));
  const [current, setCurrent] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [top, setTop] = useState<Card>(() => ({ ...randomCard(), color: 'red', value: '5' }));
  const [pickerOpen, setPickerOpen] = useState(false);

  const publicState = useMemo(
    () => makeState(playerCount, top, current % playerCount, counts, direction),
    [playerCount, top, current, counts, direction],
  );
  const { discard, landingCardId, pendingPlayRef } = useTableAnimations(publicState, 0);

  const isMyTurn = current % playerCount === 0;
  // Mock rule: same colour, same value, or wild.
  const playable = hand.filter((c) => c.color === 'wild' || c.color === top.color || c.value === top.value).map((c) => c.id);

  const opponents: Opponent[] = NAMES.slice(1, playerCount).map((name, k) => ({
    name,
    playerIndex: k + 1,
    cardCount: counts[k + 1],
    hasCalledUno: counts[k + 1] === 1,
    isDisconnected: false,
    isCurrentTurn: current % playerCount === k + 1,
  }));

  const nextTurn = () => setCurrent((c) => (c + direction + playerCount) % playerCount);

  const playMine = (cardId: string, origin?: PlayOrigin) => {
    const card = hand.find((c) => c.id === cardId);
    if (!card) return;
    pendingPlayRef.current = { cardId, origin };
    setHand((h) => h.filter((c) => c.id !== cardId));
    setTop(card);
    nextTurn();
  };

  const opponentPlays = () => {
    const who = current % playerCount;
    if (who === 0) return;
    const card = randomCard();
    setTop(card);
    setCounts((cs) => cs.map((n, i) => (i === who ? Math.max(1, n - 1) : n)));
    nextTurn();
  };

  const opponentDraws = (n: number) => {
    const who = current % playerCount === 0 ? 1 : current % playerCount;
    setCounts((cs) => cs.map((c, i) => (i === who ? c + n : c)));
  };

  return (
    <div className="game-page">
      <div className="dev-toolbar">
        <DevNav />
        <label>
          Players
          <select value={playerCount} onChange={(e) => setPlayerCount(Number(e.target.value))}>
            {[2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button onClick={() => setCurrent(0)}>My turn</button>
        <button onClick={nextTurn}>Next turn</button>
        <button onClick={opponentPlays} disabled={isMyTurn}>Opp. plays</button>
        <button onClick={() => opponentDraws(2)}>Opp. +2</button>
        <button onClick={() => setHand((h) => [...h, randomCard()])}>I draw</button>
        <button onClick={() => setHand((h) => [...h, ...Array.from({ length: 6 }, randomCard)])}>+6 cards</button>
        <button onClick={() => setDirection((d) => (d === 1 ? -1 : 1))}>Reverse</button>
        <button onClick={() => setPickerOpen(true)}>Colour picker</button>
        <button onClick={toggleMuted}>{muted ? '🔇' : '🔊'}</button>
      </div>

      <OpponentArc opponents={opponents} />
      <div className="table-wrap">
        <TableCenter
          discard={discard.length ? discard : [top]}
          hiddenTopId={landingCardId}
          currentColor={publicState.currentColor}
          direction={direction}
          drawPileCount={64}
          pendingDrawCount={0}
          canDraw={isMyTurn}
          canPass={false}
          onDraw={() => setHand((h) => [...h, randomCard()])}
          onPass={() => {}}
        />
      </div>
      <div className="turn-row">
        <span />
        <div className={`turn-banner ${isMyTurn ? 'mine' : ''}`}>
          {!isMyTurn && (
            <span className="banner-avatar" style={{ '--seat-color': '#4aa8ff' } as React.CSSProperties}>
              {NAMES[current % playerCount].charAt(0)}
            </span>
          )}
          <span className="banner-text">{isMyTurn ? 'Your turn!' : `${NAMES[current % playerCount]}'s turn`}</span>
          <span className="banner-timer">⏱ 0:24</span>
        </div>
        <span />
      </div>
      <div id="my-player-area" className="my-area">
        <PlayerHand cards={hand} isMyTurn={isMyTurn} playableCardIds={playable} onPlayCard={playMine} />
      </div>
      <ColorPicker isOpen={pickerOpen} onSelect={() => setPickerOpen(false)} onClose={() => setPickerOpen(false)} />
    </div>
  );
}

function DevNav() {
  return (
    <nav className="dev-nav">
      <Link to="/dev/cards">Cards</Link>
      <Link to="/dev/table">Table</Link>
      <Link to="/">Home</Link>
    </nav>
  );
}

export default function DevPreview() {
  return (
    <Routes>
      <Route path="cards" element={<CardsGallery />} />
      <Route path="table" element={<TableDemo />} />
      <Route path="*" element={<CardsGallery />} />
    </Routes>
  );
}
