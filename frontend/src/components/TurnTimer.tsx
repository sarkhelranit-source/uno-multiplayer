// =====================================================
// TurnTimer — the per-turn countdown badge.
//
// Owns its own 1 Hz interval and `timeLeftMs` state so the clock ticking does
// NOT re-render the game table (cards, seats, piles). It only re-renders this
// tiny badge. It also drives the TIMEOUT fallback and reports when the "low
// time" threshold is crossed (at most twice per turn) so the parent banner can
// turn red without subscribing to every tick.
// =====================================================

import { useEffect, useRef, useState } from 'react';
import { wsService } from '../services/WebSocketService';
import type { PlayerInfo } from '../types/game';

const TURN_MS = 30_000;
const LOW_TIME_MS = 10_000;

interface TurnTimerProps {
  /** Epoch ms when the current turn started. */
  turnStartedAt: number;
  currentPlayerIndex: number;
  myPlayerIndex: number;
  players: PlayerInfo[];
  /** Called only when the low-time threshold is crossed, not every tick. */
  onLowTimeChange?: (lowTime: boolean) => void;
}

function formatTime(ms: number) {
  const totalSeconds = Math.ceil(ms / 1000);
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export default function TurnTimer({
  turnStartedAt,
  currentPlayerIndex,
  myPlayerIndex,
  players,
  onLowTimeChange,
}: TurnTimerProps) {
  const [timeLeftMs, setTimeLeftMs] = useState(() => Math.max(0, TURN_MS - (Date.now() - turnStartedAt)));

  // Keep the latest values for the interval without re-subscribing each tick.
  const lowTimeRef = useRef<boolean | null>(null);
  const latest = useRef({ currentPlayerIndex, myPlayerIndex, players, onLowTimeChange });
  latest.current = { currentPlayerIndex, myPlayerIndex, players, onLowTimeChange };

  useEffect(() => {
    // Reset low-time tracking when the turn changes.
    lowTimeRef.current = null;

    const updateTimer = () => {
      const elapsed = Date.now() - turnStartedAt;
      const remaining = Math.max(0, TURN_MS - elapsed);
      setTimeLeftMs(remaining);

      const { currentPlayerIndex, myPlayerIndex, players, onLowTimeChange } = latest.current;

      // Report low-time only when it flips, so the parent banner re-renders
      // at most twice per turn instead of every second.
      const isLow = remaining < LOW_TIME_MS;
      if (isLow !== lowTimeRef.current) {
        lowTimeRef.current = isLow;
        onLowTimeChange?.(isLow);
      }

      // If timer hits 0, the current player sends TIMEOUT. If their browser is
      // closed/dead they won't, so OTHER players send it as a fallback once the
      // timer is 2s past 0, to keep the game from getting stuck.
      if (remaining === 0) {
        const targetPlayer = players[currentPlayerIndex];
        const isCurrentPlayer = myPlayerIndex === currentPlayerIndex;
        if (isCurrentPlayer) {
          wsService.sendAction('TIMEOUT', { targetSessionId: targetPlayer?.sessionId });
        } else if (elapsed >= 32_000) {
          wsService.sendAction('TIMEOUT', { targetSessionId: targetPlayer?.sessionId });
        }
      }
    };

    updateTimer(); // Call immediately
    const intervalId = setInterval(updateTimer, 1000);
    return () => clearInterval(intervalId);
  }, [turnStartedAt]);

  return <span className="banner-timer">⏱ {formatTime(timeLeftMs)}</span>;
}
