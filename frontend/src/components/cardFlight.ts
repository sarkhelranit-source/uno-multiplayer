// Card-flight API shared by the FlyingCardLayer provider and its users.
import { createContext, useContext } from 'react';
import type { CardColor } from '../types/game';

export interface FlightPoint {
  /** Centre of the card, in viewport px. */
  x: number;
  y: number;
  rotate?: number;
  /** Relative to `size`. */
  scale?: number;
}

export interface FlightOptions {
  /** null = face-down card back. */
  card: { color: CardColor; value: string } | null;
  from: FlightPoint;
  to: FlightPoint;
  /** Card size at scale 1. */
  size: { w: number; h: number };
  duration?: number;
  delay?: number;
  /** Fade out in the last part of the flight (e.g. a card disappearing into a seat). */
  fadeOut?: boolean;
  /** Start face-down and flip face-up mid-flight (cards drawn into your hand). */
  flip?: boolean;
  onDone?: () => void;
}

export interface CardFlightApi {
  fly: (opts: FlightOptions) => void;
}

export const CardFlightContext = createContext<CardFlightApi>({
  // Without a provider, just complete immediately.
  fly: (opts) => opts.onDone?.(),
});

export function useCardFlight() {
  return useContext(CardFlightContext);
}

/** Centre of an element in viewport coordinates (null if not on screen). */
export function centerOf(el: Element | null | undefined): FlightPoint | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Untransformed size of the first card inside `root` (falls back to a sane default). */
export function cardSizeIn(root: Element | null | undefined): { w: number; h: number } {
  const card = root?.querySelector<HTMLElement>('.uno-card');
  if (card && card.offsetWidth > 0) return { w: card.offsetWidth, h: card.offsetHeight };
  return { w: 70, h: 105 };
}
