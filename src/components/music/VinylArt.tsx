import { memo, useMemo } from 'react';
import Svg, { Circle, Line, Rect } from 'react-native-svg';

/** Cover URIs of this shape are drawn locally instead of loaded. `vinyl:<seed>` */
export const VINYL_PREFIX = 'vinyl:';

export function vinylSeedFromUri(uri: string | null | undefined): string | null {
  return uri && uri.startsWith(VINYL_PREFIX) ? uri.slice(VINYL_PREFIX.length) || 'sonara' : null;
}

export function newVinylSeed(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** [background, line colour]. Every pair keeps a contrast of at least 5:1. */
const COLORWAYS: readonly (readonly [string, string])[] = [
  ['#6B5445', '#F3DFC8'], // cocoa + cream
  ['#2A1B4D', '#B8A5FF'], // violet
  ['#0F3A4A', '#8FE3E6'], // ocean
  ['#1F3B2D', '#B7E4B0'], // forest
  ['#5A2A1E', '#FFC4A3'], // rust
  ['#4A1D36', '#FFB8D6'], // rose
  ['#1F2937', '#CBD5E1'], // slate
  ['#4A3B10', '#F5DB7A'], // mustard
  ['#1B2358', '#A9B8FF'], // indigo
  ['#0E3B36', '#9FF0D6'], // teal
  ['#3B1F4F', '#E1B5FF'], // plum
  ['#2B2523', '#E8D9C5'], // charcoal
];

/** xmur3 hash feeding mulberry32: tiny, deterministic, well distributed. */
function makeRandom(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = Math.imul(h ^ (h >>> 16), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Design {
  bg: string;
  ink: string;
  cx: number;
  cy: number;
  radius: number;
  grooves: number[];
  gaps: Set<number>;
  labelRadius: number;
  labelStyle: 0 | 1 | 2;
  pivot: { x: number; y: number };
  target: { x: number; y: number };
  armAngle: number;
}

function design(seed: string, compact: boolean): Design {
  const rand = makeRandom(seed);
  const [bg, ink] = COLORWAYS[Math.floor(rand() * COLORWAYS.length)] ?? COLORWAYS[0]!;
  const cx = 50;
  const cy = 53;
  const radius = 40;
  const labelRadius = 11 + rand() * 6;
  const grooveCount = compact ? 6 + Math.floor(rand() * 3) : 12 + Math.floor(rand() * 9);
  const first = radius - 3.4;
  const last = labelRadius + 3.4;
  const grooves = Array.from({ length: grooveCount }, (_, i) =>
    first - ((first - last) * i) / (grooveCount - 1),
  );
  // Two or three thicker rings read as the gaps between tracks.
  const gaps = new Set<number>();
  const gapCount = 2 + Math.floor(rand() * 2);
  while (gaps.size < gapCount) gaps.add(1 + Math.floor(rand() * (grooveCount - 2)));

  const left = rand() < 0.5;
  const pivot = { x: left ? 9 : 91, y: 9 };
  // Needle lands in the upper outer half of the record, towards the pivot's side.
  const a = ((left ? 215 + rand() * 24 : 301 + rand() * 24) * Math.PI) / 180;
  const reach = radius * (0.58 + rand() * 0.18);
  const target = { x: cx + Math.cos(a) * reach, y: cy + Math.sin(a) * reach };
  const armAngle = (Math.atan2(target.y - pivot.y, target.x - pivot.x) * 180) / Math.PI;

  return {
    bg,
    ink,
    cx,
    cy,
    radius,
    grooves,
    gaps,
    labelRadius,
    labelStyle: Math.floor(rand() * 3) as 0 | 1 | 2,
    pivot,
    target,
    armAngle,
  };
}

interface VinylArtProps {
  seed: string;
  size: number;
}

/**
 * Line-art record with a tonearm. The seed picks the colourway, groove density,
 * track gaps, label style and where the needle sits, so each playlist looks
 * its own while sharing one visual language.
 */
function VinylArtBase({ seed, size }: VinylArtProps) {
  const compact = size < 64;
  const d = useMemo(() => design(seed, compact), [seed, compact]);
  // Keep hairlines visible when the 100-unit canvas is drawn small.
  const k = compact ? 2.1 : size < 130 ? 1.35 : 1;
  const w = 0.55 * k;

  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect width={100} height={100} fill={d.bg} />

      <Circle cx={d.cx} cy={d.cy} r={d.radius} stroke={d.ink} strokeWidth={1.5 * k} fill="none" />
      {d.grooves.map((r, i) => (
        <Circle
          key={i}
          cx={d.cx}
          cy={d.cy}
          r={r}
          stroke={d.ink}
          strokeWidth={d.gaps.has(i) ? w * 2.6 : w}
          strokeOpacity={d.gaps.has(i) ? 1 : 0.85}
          fill="none"
        />
      ))}

      {/* Label */}
      <Circle
        cx={d.cx}
        cy={d.cy}
        r={d.labelRadius}
        stroke={d.ink}
        strokeWidth={1.3 * k}
        fill={d.labelStyle === 1 ? d.ink : d.bg}
        fillOpacity={d.labelStyle === 1 ? 0.22 : 1}
      />
      {d.labelStyle === 2 ? (
        <Circle
          cx={d.cx}
          cy={d.cy}
          r={d.labelRadius * 0.58}
          stroke={d.ink}
          strokeWidth={0.9 * k}
          fill="none"
        />
      ) : null}
      <Circle cx={d.cx} cy={d.cy} r={1.7 * (compact ? 1.3 : 1)} fill={d.ink} />

      {/* Tonearm: a bg-coloured underlay keeps it clean where it crosses grooves. */}
      <Line
        x1={d.pivot.x}
        y1={d.pivot.y}
        x2={d.target.x}
        y2={d.target.y}
        stroke={d.bg}
        strokeWidth={4.2 * k}
        strokeLinecap="round"
      />
      <Line
        x1={d.pivot.x}
        y1={d.pivot.y}
        x2={d.target.x}
        y2={d.target.y}
        stroke={d.ink}
        strokeWidth={1.3 * k}
        strokeLinecap="round"
      />
      <Circle cx={d.pivot.x} cy={d.pivot.y} r={2.6 * k} fill={d.bg} stroke={d.ink} strokeWidth={1.1 * k} />
      <Rect
        x={d.target.x - 3.2}
        y={d.target.y - 1.7}
        width={6.4}
        height={3.4}
        rx={0.9}
        fill={d.ink}
        transform={`rotate(${d.armAngle} ${d.target.x} ${d.target.y})`}
      />
    </Svg>
  );
}

export const VinylArt = memo(VinylArtBase);
