import Constants from 'expo-constants';
import {
  type ApiAlbum,
  type ApiImage,
  type ApiPage,
  type ApiPlaylist,
  type ApiTrack,
  type ImportedCollection,
  type ImportedTrack,
  SpotifyError,
} from './types';
import type { SpotifyResource } from './parseUrl';

/**
 * The app NEVER holds Spotify credentials. It talks to your own backend
 * (see /backend), which does the client-credentials OAuth exchange and
 * forwards read-only metadata requests. Configure with EXPO_PUBLIC_SPOTIFY_PROXY_URL.
 */
function proxyBase(): string {
  const fromEnv = process.env.EXPO_PUBLIC_SPOTIFY_PROXY_URL;
  const fromConfig = (Constants.expoConfig?.extra as { spotifyProxyUrl?: string } | undefined)?.spotifyProxyUrl;
  const base = fromEnv ?? fromConfig;
  if (!base) {
    throw new SpotifyError(
      'Spotify import is not configured. Set EXPO_PUBLIC_SPOTIFY_PROXY_URL to your backend’s address.',
      'not-configured',
    );
  }
  return base.replace(/\/+$/, '');
}

export function isSpotifyConfigured(): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_SPOTIFY_PROXY_URL ??
      (Constants.expoConfig?.extra as { spotifyProxyUrl?: string } | undefined)?.spotifyProxyUrl,
  );
}

const MAX_RETRIES = 3;
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

async function request<T>(path: string, signal?: AbortSignal, attempt = 0): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${proxyBase()}${path}`, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new SpotifyError('Couldn’t reach the import service. Check your connection.', 'network');
  }

  if (res.status === 429) {
    const retryAfter = Number(res.headers.get('Retry-After') ?? '1');
    if (attempt < MAX_RETRIES) {
      await sleep(Math.min(Math.max(retryAfter, 1), 10) * 1000);
      return request<T>(path, signal, attempt + 1);
    }
    throw new SpotifyError('Spotify is rate limiting requests. Try again in a minute.', 'rate-limited', retryAfter);
  }
  if (res.status === 404) throw new SpotifyError('Spotify couldn’t find that link.', 'not-found');
  if (res.status === 401 || res.status === 403) {
    throw new SpotifyError(
      'That item is private or not available to this app. Make the playlist public and try again.',
      'private',
    );
  }
  if (!res.ok) throw new SpotifyError(`The import service returned an error (${res.status}).`, 'server');
  return (await res.json()) as T;
}

const bestImage = (images: ApiImage[] | undefined): string | null => {
  if (!images?.length) return null;
  // Prefer ~640px: sharp on the player, not wasteful in lists.
  const sorted = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0));
  return (sorted.find((i) => (i.width ?? 0) <= 700) ?? sorted[0])?.url ?? null;
};

function normalizeTrack(t: ApiTrack, fallbackAlbum?: ApiAlbum): ImportedTrack | null {
  if (!t.id || t.is_local || (t.type && t.type !== 'track')) return null;
  const album = t.album ?? fallbackAlbum;
  return {
    spotifyId: t.id,
    title: t.name,
    artist: t.artists.map((a) => a.name).join(', ') || 'Unknown Artist',
    album: album?.name ?? null,
    artworkUri: bestImage(album?.images),
    duration: Math.round(t.duration_ms / 1000),
    albumReleaseDate: album?.release_date ?? null,
  };
}

/** Follows `next` links page by page; the proxy accepts the same path+query. */
async function collectPages<T>(first: ApiPage<T>, signal?: AbortSignal): Promise<T[]> {
  const items = [...first.items];
  let next = first.next;
  while (next) {
    const url = new URL(next);
    const page = await request<ApiPage<T>>(`/v1${url.pathname.replace(/^\/v1/, '')}${url.search}`, signal);
    items.push(...page.items);
    next = page.next;
  }
  return items;
}

export async function fetchSpotifyResource(
  resource: SpotifyResource,
  signal?: AbortSignal,
): Promise<ImportedCollection> {
  if (resource.type === 'track') {
    const t = await request<ApiTrack>(`/v1/tracks/${resource.id}`, signal);
    const track = normalizeTrack(t);
    return {
      type: 'track',
      spotifyId: resource.id,
      name: t.name,
      description: null,
      artworkUri: bestImage(t.album?.images),
      owner: t.artists.map((a) => a.name).join(', '),
      tracks: track ? [track] : [],
      skipped: track ? 0 : 1,
    };
  }

  if (resource.type === 'album') {
    const album = await request<ApiAlbum>(`/v1/albums/${resource.id}`, signal);
    const rows = await collectPages(album.tracks, signal);
    const tracks = rows.map((t) => normalizeTrack(t, album)).filter((t): t is ImportedTrack => t !== null);
    return {
      type: 'album',
      spotifyId: resource.id,
      name: album.name,
      description: null,
      artworkUri: bestImage(album.images),
      owner: album.artists?.map((a) => a.name).join(', ') ?? null,
      tracks,
      skipped: rows.length - tracks.length,
    };
  }

  const playlist = await request<ApiPlaylist>(`/v1/playlists/${resource.id}`, signal);
  const rows = playlist.tracks ? await collectPages(playlist.tracks, signal) : [];
  const tracks = rows
    .map((r) => (r.track ? normalizeTrack(r.track) : null))
    .filter((t): t is ImportedTrack => t !== null);
  return {
    type: 'playlist',
    spotifyId: resource.id,
    name: playlist.name,
    description: playlist.description?.replace(/<[^>]+>/g, '') || null,
    artworkUri: bestImage(playlist.images),
    owner: playlist.owner?.display_name ?? null,
    tracks,
    skipped: rows.length - tracks.length,
  };
}
