import type { TrackQuery } from './types';

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\(.*?\)|\[.*?\]/g, ' ') // "(feat. X)", "[Remastered]"
    .replace(/\b(feat|ft|featuring|remaster(ed)?|live|version)\b.*$/g, ' ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function tokenSimilarity(a: string, b: string): number {
  const ta = new Set(normalize(a).split(' ').filter(Boolean));
  const tb = new Set(normalize(b).split(' ').filter(Boolean));
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const t of ta) if (tb.has(t)) shared++;
  return (2 * shared) / (ta.size + tb.size); // Dice coefficient
}

/** 0..1. Title and artist dominate; duration is a small tie-breaker when known. */
export function scoreMatch(want: TrackQuery, got: TrackQuery): number {
  const title = tokenSimilarity(want.title, got.title);
  const artist = tokenSimilarity(want.artist, got.artist);
  let score = title * 0.6 + artist * 0.4;
  if (want.duration > 0 && got.duration > 0) {
    const diff = Math.abs(want.duration - got.duration);
    score = score * 0.9 + (diff <= 5 ? 0.1 : diff <= 15 ? 0.05 : 0);
  }
  return Math.min(1, score);
}

/** Below this we show "no authorized source" rather than a doubtful match. */
export const MIN_ACCEPTABLE_SCORE = 0.7;
