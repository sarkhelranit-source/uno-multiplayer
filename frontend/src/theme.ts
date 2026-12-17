// Shared visual constants and small card helpers (kept out of component files
// so React fast refresh keeps working).
import type { CardColor } from './types/game';

// Literal card colours, kept in sync with the --uno-* tokens in index.css.
// SVG presentation attributes can't reliably use CSS variables, so the card
// art uses these values directly.
export const CARD_HEX = {
  red: '#e3262c',
  blue: '#0a6fc2',
  green: '#3aa53c',
  yellow: '#f7d117',
  black: '#1b1b1b',
} as const;

/** Avatar colour per seat (by index in the room), stable across screens. */
export const SEAT_COLORS = ['#ff8a3d', '#4aa8ff', '#5be07a', '#c77dff', '#ff5fa2', '#ffd23f', '#38d6cf', '#ff6b6b'];

export function seatColor(playerIndex: number): string {
  return SEAT_COLORS[Math.max(0, playerIndex) % SEAT_COLORS.length];
}

/** Accessible name for a card, e.g. "Red 7", "Blue skip", "Wild draw four". */
export function cardLabel(color: CardColor, value: string): string {
  const names: Record<string, string> = {
    skip: 'skip',
    reverse: 'reverse',
    draw2: 'draw two',
    wild: 'Wild',
    wild4: 'Wild draw four',
  };
  if (value === 'wild' || value === 'wild4') return names[value];
  const c = color.charAt(0).toUpperCase() + color.slice(1);
  return `${c} ${names[value] ?? value}`;
}

/**
 * Stable pseudo-random tilt for a card on the discard pile, so the pile looks
 * tossed but doesn't jitter between renders. The top card is straightened a
 * little so it stays easy to read.
 */
export function discardTilt(id: string, isTop: boolean): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const tilt = ((Math.abs(h) % 25) - 12) * 1.1;
  return isTop ? tilt * 0.4 : tilt;
}
