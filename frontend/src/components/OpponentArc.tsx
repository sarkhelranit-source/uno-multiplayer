import { memo } from 'react';
import { motion } from 'framer-motion';
import { seatColor } from '../theme';
import './OpponentArc.css';

export interface Opponent {
  name: string;
  /** Index in publicState.players — keeps each player's colour stable. */
  playerIndex: number;
  cardCount: number;
  hasCalledUno: boolean;
  isDisconnected: boolean;
  isCurrentTurn: boolean;
}

interface OpponentArcProps {
  /** Already in seating order, starting with the player after you. */
  opponents: Opponent[];
}

const MAX_FAN = 5;

/**
 * Positions for n seats along the top of an ellipse, left -> right, as
 * percentages of the arc container. Seats are spaced evenly across the width
 * (so neighbours never collide, even with 7 opponents on a 320px phone) and
 * dip towards the ends to read as sitting around the table.
 */
function seatPositions(n: number): Array<{ x: number; y: number }> {
  if (n === 1) return [{ x: 50, y: 36 }];
  const margin = n >= 6 ? 8 : n >= 4 ? 12 : 22;
  return Array.from({ length: n }, (_, i) => {
    const x = margin + ((100 - 2 * margin) * i) / (n - 1);
    const t = (x - 50) / 50;
    return { x, y: 86 - 52 * Math.sqrt(Math.max(0, 1 - t * t)) };
  });
}

function OpponentArc({ opponents }: OpponentArcProps) {
  const positions = seatPositions(opponents.length);
  const density = opponents.length >= 6 ? 'dense' : opponents.length >= 4 ? 'medium' : 'roomy';

  return (
    <div className={`opponent-arc ${density}`}>
      {opponents.map((opp, i) => {
        const color = seatColor(opp.playerIndex);
        const fanCount = Math.min(opp.cardCount, MAX_FAN);
        return (
          <motion.div
            key={opp.name}
            className={[
              'seat',
              opp.isCurrentTurn && 'active',
              opp.isDisconnected && 'offline',
            ]
              .filter(Boolean)
              .join(' ')}
            // Centring via framer's x/y so it composes with the scale animation.
            style={{ left: `${positions[i].x}%`, top: `${positions[i].y}%`, x: '-50%', y: '-50%', '--seat-color': color } as React.CSSProperties}
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: i * 0.06, type: 'spring', stiffness: 320, damping: 22 }}
          >
            {/* Tiny fan of card backs showing how many cards they hold */}
            <div className="seat-fan" aria-hidden="true">
              {Array.from({ length: fanCount }, (_, k) => {
                const angle = fanCount > 1 ? -24 + (48 * k) / (fanCount - 1) : 0;
                return <span key={k} className="mini-back" style={{ transform: `rotate(${angle}deg)` }} />;
              })}
            </div>

            <div className="seat-avatar" id={`player-avatar-${opp.name}`}>
              {opp.name.charAt(0).toUpperCase()}
              <span className="seat-count" aria-label={`${opp.cardCount} cards`}>
                {opp.cardCount}
              </span>
              {opp.hasCalledUno && (
                <motion.span
                  className="seat-uno"
                  initial={{ scale: 0, rotate: -20 }}
                  animate={{ scale: 1, rotate: -8 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                >
                  UNO!
                </motion.span>
              )}
            </div>

            <span className="seat-name">{opp.name}</span>
            {opp.isDisconnected && <span className="seat-offline">offline</span>}
          </motion.div>
        );
      })}
    </div>
  );
}

export default memo(OpponentArc);
