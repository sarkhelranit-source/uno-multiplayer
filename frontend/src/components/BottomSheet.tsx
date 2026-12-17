import { useEffect } from 'react';
import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import './BottomSheet.css';

interface BottomSheetProps {
  open: boolean;
  title: string;
  /** Omit to make the sheet non-dismissable (no backdrop close, no ✕). */
  onClose?: () => void;
  children: ReactNode;
}

/**
 * Slides up from the bottom on phones (thumb-reachable); centred dialog on wider screens.
 */
export default function BottomSheet({ open, title, onClose, children }: BottomSheetProps) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="sheet panel"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sheet-grabber" aria-hidden="true" />
            <div className="sheet-header">
              <h2 className="sheet-title">{title}</h2>
              {onClose && (
                <button type="button" className="sheet-close" onClick={onClose} aria-label="Close">
                  ✕
                </button>
              )}
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
