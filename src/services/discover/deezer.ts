/**
 * Deezer's public chart endpoints (no key, no account) for the Discover screen.
 * Metadata only: Deezer audio is never played or saved here. Tapping a song
 * searches the open catalogues (Audius, Jamendo, Internet Archive) instead.
 */
const API = 'https://api.deezer.com';

export interface ChartTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  duration: number;
}
export interface ChartArtist {
  id: string;
  name: string;
  artworkUrl: string | null;
}

export const GENRES = [
  { id: 0, label: 'All' },
  { id: 132, label: 'Pop' },
  { id: 116, label: 'Hip-hop' },
  { id: 152, label: 'Rock' },
  { id: 113, label: 'Dance' },
  { id: 165, label: 'R&B' },
  { id: 85, label: 'Alternative' },
  { id: 129, label: 'Jazz' },
  { id: 98, label: 'Classical' },
] as const;

interface RawTrack {
  id: number;
  title: string;
  duration?: number;
  artist?: { name?: string };
  album?: { title?: string; cover_medium?: string; cover_big?: string };
}
interface RawArtist {
  id: number;
  name: string;
  picture_medium?: string;
  picture_big?: string;
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new Error('Couldn’t reach the charts. Check your connection.');
  }
  if (!res.ok) throw new Error('The charts are unavailable right now.');
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (json.error) throw new Error('The charts are unavailable right now.');
  return json;
}

export interface Charts {
  tracks: ChartTrack[];
  artists: ChartArtist[];
}

export async function fetchCharts(genreId: number, signal?: AbortSignal): Promise<Charts> {
  const [tracks, artists] = await Promise.all([
    get<{ data?: RawTrack[] }>(`/chart/${genreId}/tracks?limit=30`, signal),
    get<{ data?: RawArtist[] }>(`/chart/${genreId}/artists?limit=12`, signal),
  ]);
  return {
    tracks: (tracks.data ?? []).map((t) => ({
      id: String(t.id),
      title: t.title,
      artist: t.artist?.name ?? 'Unknown artist',
      album: t.album?.title ?? '',
      artworkUrl: t.album?.cover_big ?? t.album?.cover_medium ?? null,
      duration: t.duration ?? 0,
    })),
    artists: (artists.data ?? []).map((a) => ({
      id: String(a.id),
      name: a.name,
      artworkUrl: a.picture_big ?? a.picture_medium ?? null,
    })),
  };
}
