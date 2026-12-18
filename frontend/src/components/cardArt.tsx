// =====================================================
// cardArt.tsx — official-style UNO card faces, drawn as SVG.
//
// Every face is ONE <svg viewBox="0 0 100 150"> so it scales crisply to any
// card size. Our own drawing in the classic style: white border, coloured
// body, tilted white oval, white numerals with a heavy black outline, and the
// classic skip / reverse / draw-two / wild / wild-draw-four artwork.
// =====================================================

import { memo, useId } from 'react';
import type { ReactNode } from 'react';
import { CARD_HEX } from '../theme';
import type { CardColor } from '../types/game';

const BODY: Record<CardColor, string> = {
  red: CARD_HEX.red,
  blue: CARD_HEX.blue,
  green: CARD_HEX.green,
  yellow: CARD_HEX.yellow,
  wild: CARD_HEX.black,
};

const INK = '#111';
const W = 100;
const H = 150;
const CX = W / 2;
const CY = H / 2;
/** The signature oval leans to the right, like the printed cards. */
const OVAL_TILT = 30;
const OVAL_RX = 35;
const OVAL_RY = 61;

/* ---------- Building blocks ---------- */

function CardFrame({ body, children }: { body: string; children: ReactNode }) {
  return (
    <>
      {/* White printed border */}
      <rect x="0" y="0" width={W} height={H} rx="9" fill="#fff" />
      {/* Coloured body */}
      <rect x="5" y="5" width={W - 10} height={H - 10} rx="6" fill={body} />
      {children}
    </>
  );
}

function OvalRing() {
  return (
    <ellipse
      cx={CX}
      cy={CY}
      rx={OVAL_RX}
      ry={OVAL_RY}
      transform={`rotate(${OVAL_TILT} ${CX} ${CY})`}
      fill="rgba(255,255,255,0.10)"
      stroke="#fff"
      strokeWidth="4"
    />
  );
}

/** White text with a heavy black outline and a hard drop shadow. */
function OutlinedText({
  x,
  y,
  size,
  children,
  fill = '#fff',
  shadow = true,
}: {
  x: number;
  y: number;
  size: number;
  children: ReactNode;
  fill?: string;
  shadow?: boolean;
}) {
  const common = {
    x,
    y,
    textAnchor: 'middle' as const,
    dominantBaseline: 'central' as const,
    fontSize: size,
    style: { fontFamily: "'Lilita One', 'Fredoka', system-ui, sans-serif" },
  };
  const outline = Math.max(2.2, size * 0.11);
  return (
    <>
      {shadow && (
        <text {...common} x={x + size * 0.05} y={y + size * 0.07} fill={INK} stroke={INK} strokeWidth={outline} strokeLinejoin="round">
          {children}
        </text>
      )}
      <text {...common} fill={fill} stroke={INK} strokeWidth={outline} strokeLinejoin="round" paintOrder="stroke">
        {children}
      </text>
    </>
  );
}

/* ---------- Centre artwork ---------- */

function SkipArt({ scale = 1 }: { scale?: number }) {
  // ⊘ — outlined ring with a diagonal bar
  const ring = (stroke: string, width: number) => (
    <>
      <circle cx="0" cy="0" r="19" fill="none" stroke={stroke} strokeWidth={width} />
      <line x1="-13.4" y1="13.4" x2="13.4" y2="-13.4" stroke={stroke} strokeWidth={width} strokeLinecap="round" />
    </>
  );
  return (
    <g transform={`translate(${CX} ${CY}) scale(${scale})`}>
      <g transform="translate(1.5 2.5)">{ring(INK, 13)}</g>
      {ring(INK, 13)}
      {ring('#fff', 7)}
    </g>
  );
}

// An arrow pointing along +x, centred on its own origin.
const ARROW = 'M -16 -4.2 L 3 -4.2 L 3 -11 L 17 0 L 3 11 L 3 4.2 L -16 4.2 Z';

function ReverseArt({ scale = 1 }: { scale?: number }) {
  const arrows = (dx: number, dy: number, fill: string, stroke: string, width: number) => (
    <g transform={`translate(${dx} ${dy})`}>
      <path d={ARROW} transform="translate(-8.5 -8.5) rotate(-45)" fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
      <path d={ARROW} transform="translate(8.5 8.5) rotate(135)" fill={fill} stroke={stroke} strokeWidth={width} strokeLinejoin="round" />
    </g>
  );
  return (
    <g transform={`translate(${CX} ${CY}) scale(${scale})`}>
      {arrows(1.5, 2.5, INK, INK, 4)}
      {arrows(0, 0, '#fff', INK, 3.2)}
    </g>
  );
}

function MiniCard({ x, y, rotate, fill, stroke = INK }: { x: number; y: number; rotate: number; fill: string; stroke?: string }) {
  return (
    <rect
      x={-11}
      y={-16}
      width="22"
      height="32"
      rx="3.5"
      transform={`translate(${x} ${y}) rotate(${rotate})`}
      fill={fill}
      stroke={stroke}
      strokeWidth="3"
    />
  );
}

function DrawTwoArt() {
  return (
    <g>
      <g transform="translate(1.5 2.5)">
        <MiniCard x={CX - 6} y={CY - 8} rotate={-8} fill={INK} />
        <MiniCard x={CX + 6} y={CY + 8} rotate={-8} fill={INK} />
      </g>
      <MiniCard x={CX - 6} y={CY - 8} rotate={-8} fill="#fff" />
      <MiniCard x={CX + 6} y={CY + 8} rotate={-8} fill="#fff" />
    </g>
  );
}

function WildDrawFourArt() {
  // Four small cards in the four colours, like the printed Wild Draw Four.
  return (
    <g>
      <MiniCard x={CX - 11} y={CY - 2} rotate={-14} fill={CARD_HEX.blue} stroke="#fff" />
      <MiniCard x={CX + 9} y={CY - 13} rotate={10} fill={CARD_HEX.yellow} stroke="#fff" />
      <MiniCard x={CX - 4} y={CY + 14} rotate={-4} fill={CARD_HEX.green} stroke="#fff" />
      <MiniCard x={CX + 13} y={CY + 6} rotate={14} fill={CARD_HEX.red} stroke="#fff" />
    </g>
  );
}

/** Oval split into the four colours. Used for the wild centre and corners. */
function WildOval({ clipId, cx = CX, cy = CY, rx = OVAL_RX, ry = OVAL_RY, ring = 4 }: {
  clipId: string;
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  ring?: number;
}) {
  return (
    <g transform={`rotate(${OVAL_TILT} ${cx} ${cy})`}>
      <clipPath id={clipId}>
        <ellipse cx={cx} cy={cy} rx={rx} ry={ry} />
      </clipPath>
      <g clipPath={`url(#${clipId})`}>
        <rect x={cx - rx} y={cy - ry} width={rx} height={ry} fill={CARD_HEX.red} />
        <rect x={cx} y={cy - ry} width={rx} height={ry} fill={CARD_HEX.blue} />
        <rect x={cx - rx} y={cy} width={rx} height={ry} fill={CARD_HEX.yellow} />
        <rect x={cx} y={cy} width={rx} height={ry} fill={CARD_HEX.green} />
      </g>
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="#fff" strokeWidth={ring} />
    </g>
  );
}

/* ---------- Corner marks ---------- */

function CornerMark({ value, clipId }: { value: string; clipId: string }) {
  // Drawn at the top-left; the bottom-right copy is the same group rotated 180°.
  const x = 15;
  const y = 19;
  switch (value) {
    case 'skip':
      return (
        <g transform={`translate(${x - CX} ${y - CY})`}>
          <SkipArt scale={0.36} />
        </g>
      );
    case 'reverse':
      return (
        <g transform={`translate(${x - CX} ${y - CY})`}>
          <ReverseArt scale={0.38} />
        </g>
      );
    case 'draw2':
      return <OutlinedText x={x + 2} y={y} size={17} shadow={false}>+2</OutlinedText>;
    case 'wild4':
      return <OutlinedText x={x + 2} y={y} size={17} shadow={false}>+4</OutlinedText>;
    case 'wild':
      return <WildOval clipId={clipId} cx={x} cy={y} rx={6} ry={10} ring={1.6} />;
    default:
      return <OutlinedText x={x} y={y} size={20} shadow={false}>{value}</OutlinedText>;
  }
}

/* ---------- Public faces ---------- */

export const CardFace = memo(function CardFace({ color, value }: { color: CardColor; value: string }) {
  const uid = useId().replace(/:/g, '');
  const isWild = color === 'wild' || value === 'wild' || value === 'wild4';
  const body = isWild ? BODY.wild : BODY[color];
  const underline = value === '6' || value === '9';

  let centre: ReactNode;
  switch (value) {
    case 'skip':
      centre = <SkipArt scale={1.05} />;
      break;
    case 'reverse':
      centre = <ReverseArt scale={1.05} />;
      break;
    case 'draw2':
      centre = <DrawTwoArt />;
      break;
    case 'wild4':
      centre = <WildDrawFourArt />;
      break;
    case 'wild':
      centre = null; // the four-colour oval is the artwork
      break;
    default:
      centre = (
        <>
          <OutlinedText x={CX} y={CY + 2} size={66}>{value}</OutlinedText>
          {underline && (
            <rect x={CX - 13} y={CY + 26} width="26" height="5" rx="2.5" fill="#fff" stroke={INK} strokeWidth="2.5" />
          )}
        </>
      );
  }

  return (
    <svg className="card-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <CardFrame body={body}>
        {value === 'wild' ? <WildOval clipId={`${uid}-w`} /> : <OvalRing />}
        {centre}
        <CornerMark value={value} clipId={`${uid}-c1`} />
        <g transform={`rotate(180 ${CX} ${CY})`}>
          <CornerMark value={value} clipId={`${uid}-c2`} />
        </g>
      </CardFrame>
    </svg>
  );
});

export const CardBack = memo(function CardBack() {
  return (
    <svg className="card-svg" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      <CardFrame body={BODY.wild}>
        <ellipse
          cx={CX}
          cy={CY}
          rx={OVAL_RX + 2}
          ry={OVAL_RY + 1}
          transform={`rotate(${OVAL_TILT} ${CX} ${CY})`}
          fill={CARD_HEX.red}
        />
        <g transform={`rotate(-24 ${CX} ${CY})`}>
          <OutlinedText x={CX} y={CY} size={34} fill={CARD_HEX.yellow}>UNO</OutlinedText>
        </g>
      </CardFrame>
    </svg>
  );
});

