// =====================================================
// FlyingCardLayer — animates "ghost" cards between two points on screen.
//
// Used for: your play (hand -> discard), opponents' plays (seat -> discard),
// draws (deck -> your hand / deck -> an opponent's seat).
// The real cards are swapped instantly by React; the ghost only sells the move.
// With prefers-reduced-motion, flights are skipped and onDone fires at once.
// =====================================================

import { useCallback, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { CardFace, CardBack } from './cardArt';
import { CardFlightContext } from './cardFlight';
import type { FlightOptions } from './cardFlight';
import './FlyingCardLayer.css';

interface Flight extends Required<Omit<FlightOptions, 'onDone'>> {
  id: number;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function CardFlightProvider({ children }: { children: ReactNode }) {
  const [flights, setFlights] = useState<Flight[]>([]);
  const nextId = useRef(1);
  /** Flights still in the air, with their (optional) completion callback. */
  const pending = useRef(new Map<number, (() => void) | undefined>());

  // Idempotent: safe to call from both onAnimationComplete and the safety timer.
  const finish = useCallback((id: number) => {
    if (!pending.current.has(id)) return;
    const cb = pending.current.get(id);
    pending.current.delete(id);
    setFlights((prev) => prev.filter((f) => f.id !== id));
    cb?.();
  }, []);

  const fly = useCallback(
    (opts: FlightOptions) => {
      if (prefersReducedMotion()) {
        opts.onDone?.();
        return;
      }
      const id = nextId.current++;
      const flight: Flight = {
        id,
        card: opts.card,
        from: opts.from,
        to: opts.to,
        size: opts.size,
        duration: opts.duration ?? 0.45,
        delay: opts.delay ?? 0,
        fadeOut: opts.fadeOut ?? false,
        flip: opts.flip ?? false,
      };
      pending.current.set(id, opts.onDone);
      setFlights((prev) => [...prev, flight]);
      // Safety net: never leave a caller waiting if the animation is interrupted.
      window.setTimeout(() => finish(id), (flight.delay + flight.duration) * 1000 + 400);
    },
    [finish],
  );

  const api = useMemo(() => ({ fly }), [fly]);

  return (
    <CardFlightContext.Provider value={api}>
      {children}
      <div className="flying-card-layer" aria-hidden="true">
        {flights.map((f) => (
          <motion.div
            key={f.id}
            className="flying-card"
            style={{
              left: f.to.x - f.size.w / 2,
              top: f.to.y - f.size.h / 2,
              width: f.size.w,
              height: f.size.h,
            }}
            initial={{
              x: f.from.x - f.to.x,
              y: f.from.y - f.to.y,
              rotate: f.from.rotate ?? 0,
              scale: f.from.scale ?? 1,
              opacity: 1,
            }}
            animate={{
              x: 0,
              y: 0,
              rotate: f.to.rotate ?? 0,
              scale: f.to.scale ?? 1,
              opacity: f.fadeOut ? [1, 1, 0] : 1,
            }}
            transition={{
              duration: f.duration,
              delay: f.delay,
              ease: [0.2, 0.8, 0.25, 1],
              opacity: f.fadeOut ? { duration: f.duration, delay: f.delay, times: [0, 0.75, 1] } : undefined,
            }}
            onAnimationComplete={() => finish(f.id)}
          >
            {f.flip && f.card ? (
              <motion.div
                className="flying-card-flipper"
                initial={{ rotateY: 180 }}
                animate={{ rotateY: 0 }}
                transition={{ duration: f.duration * 0.8, delay: f.delay + f.duration * 0.15 }}
              >
                <div className="flying-card-face">
                  <CardFace color={f.card.color} value={f.card.value} />
                </div>
                <div className="flying-card-face flying-card-back">
                  <CardBack />
                </div>
              </motion.div>
            ) : f.card ? (
              <CardFace color={f.card.color} value={f.card.value} />
            ) : (
              <CardBack />
            )}
          </motion.div>
        ))}
      </div>
    </CardFlightContext.Provider>
  );
}

