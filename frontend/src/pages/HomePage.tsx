import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import UnoCard from '../components/UnoCard';
import UnoLogo from '../components/UnoLogo';
import { feedback } from '../services/feedback';
import type { CardColor } from '../types/game';
import './HomePage.css';

const HERO_HAND: Array<{ color: CardColor; value: string }> = [
  { color: 'blue', value: 'draw2' },
  { color: 'red', value: '7' },
  { color: 'wild', value: 'wild4' },
  { color: 'yellow', value: 'reverse' },
  { color: 'green', value: 'skip' },
];

export default function HomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [spread, setSpread] = useState(false);
  const pageRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef<string>('touch');

  // Invite links point at "/?join=ABCD" (the site root always loads, even on
  // static hosting) — forward them straight into the join form.
  useEffect(() => {
    const code = searchParams.get('join');
    if (code) navigate(`/lobby?mode=join&code=${encodeURIComponent(code)}`, { replace: true });
  }, [searchParams, navigate]);

  // Subtle parallax tilt that follows the pointer (desktop / pen).
  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || !pageRef.current) return;
    const { innerWidth: w, innerHeight: h } = window;
    pageRef.current.style.setProperty('--px', ((e.clientX / w) * 2 - 1).toFixed(3));
    pageRef.current.style.setProperty('--py', ((e.clientY / h) * 2 - 1).toFixed(3));
  };

  const mid = (HERO_HAND.length - 1) / 2;

  return (
    <div className="page home-page" ref={pageRef} onPointerMove={handlePointerMove}>
      <motion.div
        className="home-logo"
        initial={{ scale: 0.4, rotate: -20, opacity: 0 }}
        animate={{ scale: 1, rotate: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 13, delay: 0.1 }}
      >
        <UnoLogo width={300} subtitle />
      </motion.div>

      {/* A fanned hand of real cards — tap to fan it out */}
      <button
        type="button"
        className={`hero-fan ${spread ? 'spread' : ''}`}
        onPointerDown={(e) => {
          lastPointer.current = e.pointerType;
        }}
        onClick={() => {
          // Mice already fan the cards on hover; a click shouldn't undo that.
          if (lastPointer.current !== 'mouse') setSpread((s) => !s);
          feedback('draw', { haptic: true });
        }}
        // Hover-to-fan for mice only: a touch tap also emits enter/leave events,
        // which would cancel out the click toggle.
        onPointerEnter={(e) => e.pointerType === 'mouse' && setSpread(true)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setSpread(false)}
        aria-label="Fan out the cards"
      >
        <div className="hero-fan-tilt">
          {HERO_HAND.map((card, i) => {
            const offset = i - mid;
            return (
              <motion.div
                key={i}
                className="hero-card"
                style={{ '--offset': offset } as React.CSSProperties}
                initial={{ y: 160, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.35 + i * 0.08, type: 'spring', stiffness: 240, damping: 20 }}
              >
                <UnoCard color={card.color} value={card.value} />
              </motion.div>
            );
          })}
        </div>
      </button>

      <motion.div
        className="home-actions"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
      >
        <p className="home-tagline">Grab your friends. 2–8 players, no sign-up.</p>
        <button
          id="create-room-btn"
          type="button"
          className="btn btn-primary btn-lg btn-block"
          onClick={() => navigate('/lobby?mode=create')}
        >
          Create a room
        </button>
        <button
          id="join-room-btn"
          type="button"
          className="btn btn-red btn-lg btn-block"
          onClick={() => navigate('/lobby?mode=join')}
        >
          Join with a code
        </button>
      </motion.div>
    </div>
  );
}
