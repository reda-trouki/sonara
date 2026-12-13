import {
  type CatalogDownload,
  type CatalogProvider,
  type CatalogTrack,
  CatalogError,
} from "./types";
import { getJson } from "./http";

const API = "https://www.googleapis.com/youtube/v3";

const API_KEY = process.env.EXPO_PUBLIC_YOUTUBE_API_KEY ?? "";

const SEARCH_LIMIT = 20;

interface YouTubeThumbnail {
  url?: string;
  width?: number;
  height?: number;
}

interface YouTubeThumbnails {
  default?: YouTubeThumbnail;
  medium?: YouTubeThumbnail;
  high?: YouTubeThumbnail;
  standard?: YouTubeThumbnail;
  maxres?: YouTubeThumbnail;
}

interface YouTubeSearchItem {
  id?: {
    kind?: string;
    videoId?: string;
  };
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    publishedAt?: string;
    thumbnails?: YouTubeThumbnails;
  };
}

interface YouTubeVideoItem {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    channelTitle?: string;
    thumbnails?: YouTubeThumbnails;
  };
  contentDetails?: {
    duration?: string;
  };
}

interface YouTubeSearchResponse {
  items?: YouTubeSearchItem[];
  pageInfo?: {
    totalResults?: number;
  };
}

interface YouTubeVideoResponse {
  items?: YouTubeVideoItem[];
}

function requireApiKey(): void {
  if (!API_KEY) {
    throw new CatalogError("Missing EXPO_PUBLIC_YOUTUBE_API_KEY.", "server");
  }
}

function extractVideoId(input: string): string {
  const value = input.trim();

  const patterns = [
    /^[a-zA-Z0-9_-]{11}$/,
    /youtu\.be\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/watch\?.*v=([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/,
    /youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/,
  ];

  for (const pattern of patterns) {
    const match = value.match(pattern);

    if (match) {
      return pattern.source.startsWith("^") ? value : match[1];
    }
  }

  throw new CatalogError("Invalid YouTube video ID or URL.", "invalid-input");
}

function getArtwork(thumbnails?: YouTubeThumbnails): string | null {
  if (!thumbnails) return null;

  return (
    thumbnails.maxres?.url ??
    thumbnails.standard?.url ??
    thumbnails.high?.url ??
    thumbnails.medium?.url ??
    thumbnails.default?.url ??
    null
  );
}

function parseDuration(duration?: string): number {
  if (!duration) return 0;

  const match = duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);

  if (!match) return 0;

  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);

  return hours * 3600 + minutes * 60 + seconds;
}

function normalizeTrack(item: YouTubeSearchItem): CatalogTrack | null {
  const id = item.id?.videoId;
  const snippet = item.snippet;

  if (!id || !snippet?.title) return null;

  return {
    provider: "youtube",
    providerTrackId: id,
    title: snippet.title,
    artist: snippet.channelTitle ?? "Unknown channel",
    album: null,
    artworkUrl: getArtwork(snippet.thumbnails),
    duration: 0,
    externalUrl: `https://www.youtube.com/watch?v=${id}`,
    canStream: true,
    canDownload: false,
    license: null,
  };
}

async function call<T>(
  endpoint: string,
  params: Record<string, string>,
  signal?: AbortSignal,
): Promise<T> {
  requireApiKey();

  const query = new URLSearchParams({
    ...params,
    key: API_KEY,
  });

  return getJson<T>(
    `${API}/${endpoint}?${query.toString()}`,
    "YouTube",
    signal,
  );
}

async function getVideo(
  id: string,
  signal?: AbortSignal,
): Promise<YouTubeVideoItem> {
  const response = await call<YouTubeVideoResponse>(
    "videos",
    {
      part: "snippet,contentDetails",
      id,
    },
    signal,
  );

  const video = response.items?.[0];

  if (!video) {
    throw new CatalogError("This YouTube video is unavailable.", "not-found");
  }

  return video;
}

export const youtubeProvider: CatalogProvider = {
  id: "youtube",
  name: "YouTube",

  terms:
    "YouTube API Services Terms apply. Playback uses the official YouTube player. Audio extraction and offline downloads are not supported.",

  supportsDownload: false,

  isConfigured: () => API_KEY.length > 0,

  setupHint:
    "Create a YouTube Data API v3 key in Google Cloud Console and configure EXPO_PUBLIC_YOUTUBE_API_KEY.",

  async search(query, signal) {
    const normalizedQuery = query.trim();

    if (!normalizedQuery) return [];

    const response = await call<YouTubeSearchResponse>(
      "search",
      {
        part: "snippet",
        type: "video",
        videoCategoryId: "10",
        q: normalizedQuery,
        maxResults: String(SEARCH_LIMIT),
        order: "relevance",
        safeSearch: "none",
      },
      signal,
    );

    return (response.items ?? [])
      .map(normalizeTrack)
      .filter((track): track is CatalogTrack => track !== null);
  },

  async getStreamUrl(id, signal) {
    const videoId = extractVideoId(id);

    await getVideo(videoId, signal);

    // This is an official player URL, NOT a direct audio URL.
    return `https://www.youtube.com/embed/${videoId}`;
  },

  async getDownload(id, signal): Promise<CatalogDownload> {
    const videoId = extractVideoId(id);

    await getVideo(videoId, signal);

    throw new CatalogError(
      "YouTube does not provide an authorized direct audio download through the Data API. Use the official YouTube player instead.",
      "not-allowed",
    );
  },
};
