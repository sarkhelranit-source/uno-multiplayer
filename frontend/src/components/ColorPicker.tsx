import { motion } from 'framer-motion';
import BottomSheet from './BottomSheet';
import { CARD_HEX } from '../theme';
import './ColorPicker.css';

interface ColorPickerProps {
  isOpen: boolean;
  onSelect: (color: string) => void;
  onClose?: () => void;
}

// Laid out as four wedges of one big circle, in the official card colours.
const COLORS = [
  { name: 'red', label: 'Red', hex: CARD_HEX.red, wedge: 'tl' },
  { name: 'blue', label: 'Blue', hex: CARD_HEX.blue, wedge: 'tr' },
  { name: 'yellow', label: 'Yellow', hex: CARD_HEX.yellow, wedge: 'bl' },
  { name: 'green', label: 'Green', hex: CARD_HEX.green, wedge: 'br' },
] as const;

export default function ColorPicker({ isOpen, onSelect, onClose }: ColorPickerProps) {
  return (
    <BottomSheet open={isOpen} title="Pick a colour" onClose={onClose}>
      <div className="color-wheel" role="group" aria-label="Wild card colour">
        {COLORS.map((c, i) => (
          <motion.button
            key={c.name}
            type="button"
            className={`color-wedge wedge-${c.wedge} ${c.name === 'yellow' ? 'light' : ''}`}
            style={{ '--wedge-color': c.hex } as React.CSSProperties}
            onClick={() => onSelect(c.name)}
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.05 + i * 0.04, type: 'spring', stiffness: 420, damping: 22 }}
            whileTap={{ scale: 0.92 }}
          >
            {c.label}
          </motion.button>
        ))}
        <div className="color-wheel-hub" aria-hidden="true" />
      </div>
    </BottomSheet>
  );
}
