import { memo } from 'react';
import { motion } from 'framer-motion';
import { CardFace, CardBack } from './cardArt';
import { cardLabel } from '../theme';
import type { CardColor } from '../types/game';
import './UnoCard.css';

interface UnoCardProps {
  color: CardColor;
  value: string;
  id?: string;
  /** Can be played right now: bright, with a gold ring and pulse. */
  playable?: boolean;
  onClick?: (id?: string) => void;
  faceDown?: boolean;
  style?: React.CSSProperties;
  className?: string;
  delay?: number;
  /** Lifted/selected (first tap of tap-to-confirm). */
  selected?: boolean;
  /** Your turn, but this card can't be played: strongly dimmed. */
  faded?: boolean;
  /** Someone else's turn: the whole hand is softly dimmed. */
  waiting?: boolean;
}

function UnoCard({
  color,
  value,
  id,
  playable = false,
  onClick,
  faceDown = false,
  style,
  className = '',
  delay = 0,
  selected = false,
  faded = false,
  waiting = false,
}: UnoCardProps) {
  const classes = [
    'uno-card',
    faceDown ? 'uno-card-back' : color,
    playable && 'playable',
    faded && 'disabled',
    waiting && 'waiting',
    selected && 'selected',
    onClick && 'interactive',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const label = faceDown ? 'Face-down card' : cardLabel(color, value);

  return (
    <motion.div
      className={classes}
      onClick={onClick ? () => onClick(id) : undefined}
      style={style}
      role={onClick ? 'button' : 'img'}
      aria-label={playable ? `${label}, playable` : label}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick(id);
              }
            }
          : undefined
      }
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ delay, duration: 0.22 }}
    >
      {faceDown ? <CardBack /> : <CardFace color={color} value={value} />}
    </motion.div>
  );
}

export default memo(UnoCard);
