import type { Track } from '@/types';

/**
 * Lyrics from LRCLIB (https://lrclib.net), a free community database with an
 * open API and no key. Used for display only; nothing is stored on disk.
 */

export interface LyricLine {
  /** Seconds. */
  time: number;
  text: string;
}

export interface Lyrics {
  synced: LyricLine[] | null;
  plain: string | null;
  instrumental: boolean;
}

interface LrclibRecord {
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

const BASE = 'https://lrclib.net/api';
const cache = new Map<string, Lyrics | null>();

export class LyricsError extends Error {}

export function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const raw of lrc.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const text = raw.replace(/\[[^\]]*\]/g, '').trim();
    for (const m of stamps) {
      const frac = m[3] ? Number(`0.${m[3]}`) : 0;
      out.push({ time: Number(m[1]) * 60 + Number(m[2]) + frac, text });
    }
  }
  return out.sort((a, b) => a.time - b.time);
}

function toLyrics(rec: LrclibRecord): Lyrics {
  const synced = rec.syncedLyrics ? parseLrc(rec.syncedLyrics) : null;
  return {
    synced: synced && synced.length > 0 ? synced : null,
    plain: rec.plainLyrics?.trim() || null,
    instrumental: Boolean(rec.instrumental),
  };
}

async function request<T>(url: string, signal?: AbortSignal): Promise<T | null> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new LyricsError('Couldn’t reach the lyrics service. Check your connection.');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new LyricsError('The lyrics service is busy. Try again in a moment.');
  return (await res.json()) as T;
}

/** Returns null when no lyrics exist for the song. */
export async function fetchLyrics(track: Track, signal?: AbortSignal): Promise<Lyrics | null> {
  const key = track.id;
  if (cache.has(key)) return cache.get(key) ?? null;

  const q = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
  if (track.album) q.set('album_name', track.album);
  if (track.duration > 0) q.set('duration', String(Math.round(track.duration)));

  let rec = await request<LrclibRecord>(`${BASE}/get?${q.toString()}`, signal);
  if (!rec) {
    // Exact match failed (filenames and tags are often loose): fall back to search.
    const s = new URLSearchParams({ track_name: track.title, artist_name: track.artist });
    const list = await request<LrclibRecord[]>(`${BASE}/search?${s.toString()}`, signal);
    rec = list?.find((r) => r.syncedLyrics) ?? list?.find((r) => r.plainLyrics || r.instrumental) ?? null;
  }
  const result = rec ? toLyrics(rec) : null;
  cache.set(key, result);
  return result;
}
