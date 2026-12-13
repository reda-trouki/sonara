
import type {
  CatalogDownload,
  CatalogProvider,
  CatalogTrack,
} from './types';

const PROVIDER_ID = 'spotify-downloader';
const API_BASE_URL = 'https://spotify-downloader9.p.rapidapi.com';
const API_HOST = 'spotify-downloader9.p.rapidapi.com';

const RAPIDAPI_KEY = process.env.EXPO_PUBLIC_RAPIDAPI_KEY;

const SEARCH_LIMIT = 20;
const DOWNLOAD_URL_CACHE_TTL = 50 * 60 * 1000;

/* -------------------------------------------------------------------------- */
/* API types                                                                   */
/* -------------------------------------------------------------------------- */

interface SpotifyImage {
  url?: string;
  width?: number | null;
  height?: number | null;
}

interface SpotifyArtist {
  profile?: {
    name?: string;
  };
  name?: string;
}

interface SpotifySearchTrack {
  type?: string;
  id?: string;
  uri?: string;
  name?: string;
  artists?: {
    items?: SpotifyArtist[];
  };
  duration?: {
    totalMilliseconds?: number;
  };
  albumOfTrack?: {
    id?: string;
    name?: string;
    coverArt?: SpotifyImage[];
  };
  playability?: {
    playable?: boolean;
    reason?: string;
  };
  itemV2?: {
    data?: SpotifySearchTrack;
  };
}

interface SpotifySearchResponse {
  success: boolean;
  message?: string;
  data?: {
    tracks?: {
      items?: SpotifySearchTrack[];
      totalCount?: number;
    };
  };
}

interface SpotifyDownloadData {
  id?: string;
  title?: string;
  artist?: string;
  album?: string;
  cover?: string;
  duration?: number;
  format?: string;
  sizeBytes?: number;
  downloadLink?: string;
  downloadUrl?: string;
}

interface SpotifyDownloadResponse {
  success: boolean;
  message?: string;
  data?: SpotifyDownloadData;
}

interface CachedDownload {
  url: string;
  expiresAt: number;
  sizeBytes?: number;
  extension: string;
}

/* -------------------------------------------------------------------------- */
/* Cache                                                                       */
/* -------------------------------------------------------------------------- */

const downloadCache = new Map<string, CachedDownload>();

/* -------------------------------------------------------------------------- */
/* HTTP                                                                        */
/* -------------------------------------------------------------------------- */

function getHeaders(): HeadersInit {
  if (!RAPIDAPI_KEY) {
    throw new Error(
      'Missing EXPO_PUBLIC_RAPIDAPI_KEY environment variable.',
    );
  }

  return {
    'x-rapidapi-key': RAPIDAPI_KEY,
    'x-rapidapi-host': API_HOST,
    Accept: 'application/json',
  };
}

async function apiRequest<T>(
  endpoint: string,
  params: Record<string, string | number>,
  signal?: AbortSignal,
): Promise<T> {
  const url = new URL(`${API_BASE_URL}/${endpoint}`);

  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, String(value));
  }

  const response = await fetch(url.toString(), {
    method: 'GET',
    headers: getHeaders(),
    signal,
  });

  const text = await response.text();

  let json: unknown;

  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      `Spotify API returned invalid JSON (${response.status}).`,
    );
  }

  if (!response.ok) {
    const message =
      (json as { message?: string })?.message ??
      `Spotify API request failed (${response.status}).`;

    throw new Error(message);
  }

  return json as T;
}

/* -------------------------------------------------------------------------- */
/* Track normalization                                                        */
/* -------------------------------------------------------------------------- */

function unwrapTrack(
  raw: SpotifySearchTrack,
): SpotifySearchTrack {
  return raw?.itemV2?.data ?? raw;
}

function extractArtists(track: SpotifySearchTrack): string {
  const artists = track?.artists?.items
    ?.map((artist) => artist?.profile?.name ?? artist?.name)
    .filter((name): name is string => Boolean(name));

  return artists?.join(', ') || 'Unknown artist';
}

function extractArtwork(
  track: SpotifySearchTrack,
): string | null {
  const images: SpotifyImage[] = [
    ...(track?.albumOfTrack?.coverArt ?? []),
  ];

  const validImages = images.filter(
    (image) =>
      typeof image?.url === 'string' &&
      /^https?:\/\//i.test(image.url),
  );

  if (validImages.length === 0) {
    return null;
  }

  validImages.sort((a, b) => {
    const areaA = (a.width ?? 0) * (a.height ?? 0);
    const areaB = (b.width ?? 0) * (b.height ?? 0);

    return areaB - areaA;
  });

  return validImages[0].url ?? null;
}

function normalizeTrack(
  raw: SpotifySearchTrack,
): CatalogTrack {
  const track = unwrapTrack(raw);

  if (!track?.id || !track?.name) {
    throw new Error('Invalid Spotify track returned by search.');
  }

  return {
    provider: PROVIDER_ID,
    providerTrackId: track.id,
    title: track.name,
    artist: extractArtists(track),
    album: track.albumOfTrack?.name ?? '',
    artworkUrl: extractArtwork(track),
    duration:
      (track.duration?.totalMilliseconds ?? 0) / 1000,
    externalUrl: `https://open.spotify.com/track/${track.id}`,
    canStream: true,
    canDownload: true,
    license: null,
  };
}

/* -------------------------------------------------------------------------- */
/* Spotify ID handling                                                         */
/* -------------------------------------------------------------------------- */

function extractTrackId(input: string): string {
  const value = input.trim();

  const uriMatch = value.match(
    /^spotify:track:([a-zA-Z0-9]+)$/,
  );

  if (uriMatch) {
    return uriMatch[1];
  }

  const urlMatch = value.match(
    /open\.spotify\.com\/track\/([a-zA-Z0-9]+)/,
  );

  if (urlMatch) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9]{22}$/.test(value)) {
    return value;
  }

  throw new Error('Invalid Spotify track ID or URL.');
}

/* -------------------------------------------------------------------------- */
/* Download resolution                                                         */
/* -------------------------------------------------------------------------- */

async function resolveDownload(
  trackId: string,
  signal?: AbortSignal,
): Promise<CachedDownload> {
  const cached = downloadCache.get(trackId);

  if (cached && cached.expiresAt > Date.now()) {
    return cached;
  }

  const response = await apiRequest<SpotifyDownloadResponse>(
    'downloadSong',
    {
      songId: trackId,
    },
    signal,
  );

  if (!response?.success || !response.data) {
    throw new Error(
      response?.message ?? 'Unable to resolve this Spotify track.',
    );
  }

  const data = response.data;
  const downloadUrl = data.downloadLink ?? data.downloadUrl;

  if (
    typeof downloadUrl !== 'string' ||
    !/^https?:\/\//i.test(downloadUrl)
  ) {
    throw new Error('Spotify did not return a valid download URL.');
  }

  const extension = (
    data.format ??
    downloadUrl.split('?')[0]?.split('.').pop() ??
    'mp3'
  ).toLowerCase();

  const result: CachedDownload = {
    url: downloadUrl,
    expiresAt: Date.now() + DOWNLOAD_URL_CACHE_TTL,
    sizeBytes:
      typeof data.sizeBytes === 'number'
        ? data.sizeBytes
        : undefined,
    extension,
  };

  downloadCache.set(trackId, result);

  return result;
}

/* -------------------------------------------------------------------------- */
/* Provider                                                                     */
/* -------------------------------------------------------------------------- */

export const spotifyDownloaderProvider: CatalogProvider = {
  id: PROVIDER_ID,
  name: 'Spotify Downloader',

  terms:
    'Spotify Downloader API terms apply. Verify usage rights before downloading or redistributing music.',

  supportsDownload: true,

  isConfigured: () => Boolean(RAPIDAPI_KEY),

  async search(
    query: string,
    signal?: AbortSignal,
  ): Promise<CatalogTrack[]> {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) {
      return [];
    }

    const response = await apiRequest<SpotifySearchResponse>(
      'search',
      {
        q: normalizedQuery,
        type: 'tracks',
        limit: SEARCH_LIMIT,
        offset: 0,
      },
      signal,
    );

    if (!response?.success) {
      throw new Error(
        response?.message ?? 'Spotify search failed.',
      );
    }

    const tracks = response.data?.tracks?.items ?? [];

    return tracks
      .filter((track) => {
        const item = unwrapTrack(track);
        return Boolean(item?.id && item?.name);
      })
      .map(normalizeTrack);
  },

  async getStreamUrl(
    id: string,
    signal?: AbortSignal,
  ): Promise<string> {
    const trackId = extractTrackId(id);
    const result = await resolveDownload(trackId, signal);

    return result.url;
  },

  async getDownload(
    id: string,
    signal?: AbortSignal,
  ): Promise<CatalogDownload> {
    const trackId = extractTrackId(id);
    const result = await resolveDownload(trackId, signal);

    return {
      url: result.url,
      extension: result.extension,
      sizeBytes: result.sizeBytes ?? null,
      license: null,
    };
  },
};
