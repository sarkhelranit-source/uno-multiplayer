import { memo } from 'react';
import { motion } from 'framer-motion';
import UnoCard from './UnoCard';
import { CARD_HEX, discardTilt } from '../theme';
import type { Card, CardColor } from '../types/game';
import './TableCenter.css';

interface TableCenterProps {
  /** The last few discarded cards, oldest first (the top card is last). */
  discard: Card[];
  /** A card still flying towards the pile: keep it hidden until it lands. */
  hiddenTopId?: string | null;
  currentColor: CardColor;
  direction: 1 | -1;
  drawPileCount: number;
  pendingDrawCount: number;
  canDraw: boolean;
  canPass: boolean;
  onDraw: () => void;
  onPass: () => void;
}

const COLOR_HEX: Record<CardColor, string> = {
  red: CARD_HEX.red,
  blue: CARD_HEX.blue,
  green: CARD_HEX.green,
  yellow: CARD_HEX.yellow,
  wild: '#ffffff',
};

function TableCenter({
  discard,
  hiddenTopId,
  currentColor,
  direction,
  drawPileCount,
  pendingDrawCount,
  canDraw,
  canPass,
  onDraw,
  onPass,
}: TableCenterProps) {
  const colorHex = COLOR_HEX[currentColor] ?? '#fff';

  return (
    <div className="table-center">
      <div className="table-oval" aria-hidden="true" />

      {/* Rotating direction ring */}
      <div className={`direction-ring ${direction === 1 ? 'cw' : 'ccw'}`} aria-label={direction === 1 ? 'Play direction: clockwise' : 'Play direction: counter-clockwise'}>
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="92" fill="none" stroke="rgba(255,255,255,0.13)" strokeWidth="3" strokeDasharray="10 12" />
          {[0, 120, 240].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 100 100)`}>
              {/* chevron on the ring, pointing clockwise; the ring is mirrored for ccw */}
              <path d="M 92 1 L 106 8 L 92 15" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            </g>
          ))}
        </svg>
      </div>

      <div className="piles">
        {/* Draw pile */}
        <div className="pile-column">
          <button
            type="button"
            id="draw-pile"
            className={`deck ${canDraw ? 'can-draw' : ''}`}
            onClick={canDraw ? onDraw : undefined}
            disabled={!canDraw}
            aria-label={canDraw ? 'Draw a card' : `Draw pile, ${drawPileCount} cards`}
          >
            <span className="deck-layer deck-layer-3" aria-hidden="true" />
            <span className="deck-layer deck-layer-2" aria-hidden="true" />
            <UnoCard color="red" value="" faceDown />
            <span className="deck-count">{drawPileCount}</span>
          </button>
          <div className="pile-action">
            {canPass ? (
              <button type="button" className="btn btn-sm btn-wood" onClick={onPass}>
                Pass
              </button>
            ) : canDraw ? (
              <button type="button" className="btn btn-sm btn-blue" onClick={onDraw}>
                Draw
              </button>
            ) : (
              <span className="pile-label">Deck</span>
            )}
          </div>
        </div>

        {/* Discard pile */}
        <div className="pile-column">
          <div
            id="discard-pile"
            className="discard"
            style={{ '--current-color': colorHex } as React.CSSProperties}
          >
            <span className="discard-glow" aria-hidden="true" />
            {discard.map((card, i) => {
              const isTop = i === discard.length - 1;
              return (
                <div
                  key={card.id}
                  className="discard-card"
                  style={{
                    transform: `rotate(${discardTilt(card.id, isTop)}deg)`,
                    visibility: card.id === hiddenTopId ? 'hidden' : 'visible',
                    zIndex: i,
                  }}
                >
                  <UnoCard color={card.color} value={card.value} />
                </div>
              );
            })}
            {pendingDrawCount > 0 && (
              <motion.span
                key={pendingDrawCount}
                className="stack-badge"
                initial={{ scale: 0.4, rotate: -20 }}
                animate={{ scale: 1, rotate: -8 }}
                transition={{ type: 'spring', stiffness: 500, damping: 14 }}
              >
                +{pendingDrawCount}
              </motion.span>
            )}
          </div>
          <div className="pile-action">
            <span className="pile-label color-label" style={{ '--current-color': colorHex } as React.CSSProperties}>
              <span className="color-dot" />
              {currentColor === 'wild' ? 'Any colour' : currentColor}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default memo(TableCenter);
