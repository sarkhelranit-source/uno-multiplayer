// Our own drawing of a classic-style UNO wordmark: a tilted red oval with a
// white rim and yellow outlined letters.
import { CARD_HEX } from '../theme';

interface UnoLogoProps {
  /** Rendered width in px (height follows the 2:1.3 aspect). */
  width?: number;
  className?: string;
  /** Show the small "ONLINE" ribbon under the wordmark. */
  subtitle?: boolean;
}

export default function UnoLogo({ width = 220, className = '', subtitle = false }: UnoLogoProps) {
  const height = width * (subtitle ? 0.78 : 0.62);
  return (
    <svg
      className={`uno-logo ${className}`}
      width={width}
      height={height}
      viewBox={`0 0 200 ${subtitle ? 156 : 124}`}
      role="img"
      aria-label="UNO"
    >
      <g transform="translate(100 62) rotate(-10)">
        {/* drop shadow */}
        <ellipse cx="3" cy="6" rx="94" ry="54" fill="rgba(0,0,0,0.35)" />
        {/* white rim + red oval */}
        <ellipse cx="0" cy="0" rx="94" ry="54" fill="#fff" />
        <ellipse cx="0" cy="0" rx="86" ry="46" fill={CARD_HEX.red} />
        <ellipse cx="-8" cy="-14" rx="62" ry="22" fill="rgba(255,255,255,0.14)" />
        {/* letters: shadow pass, then outlined yellow */}
        <g
          style={{ fontFamily: "'Lilita One', 'Fredoka', system-ui, sans-serif" }}
          fontSize="70"
          textAnchor="middle"
          dominantBaseline="central"
          transform="skewX(-8)"
        >
          <text x="4" y="7" fill="#111" stroke="#111" strokeWidth="10" strokeLinejoin="round">UNO</text>
          <text x="0" y="2" fill={CARD_HEX.yellow} stroke="#111" strokeWidth="8" strokeLinejoin="round" paintOrder="stroke">
            UNO
          </text>
        </g>
      </g>
      {subtitle && (
        <g transform="translate(100 138)">
          <rect x="-46" y="-14" width="92" height="28" rx="14" fill="#111" />
          <text
            x="0"
            y="1"
            textAnchor="middle"
            dominantBaseline="central"
            fill="#fff"
            fontSize="17"
            letterSpacing="5"
            style={{ fontFamily: "'Lilita One', 'Fredoka', system-ui, sans-serif" }}
          >
            ONLINE
          </text>
        </g>
      )}
    </svg>
  );
}
