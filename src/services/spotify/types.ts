import type { SpotifyResourceType } from './parseUrl';

export interface ImportedTrack {
  spotifyId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUri: string | null;
  /** Seconds */
  duration: number;
  albumReleaseDate: string | null;
}

export interface ImportedCollection {
  type: SpotifyResourceType;
  spotifyId: string;
  name: string;
  description: string | null;
  artworkUri: string | null;
  owner: string | null;
  tracks: ImportedTrack[];
  /** Tracks Spotify listed but returned no data for (removed, local files, podcasts). */
  skipped: number;
}

export class SpotifyError extends Error {
  constructor(
    message: string,
    readonly kind: 'not-configured' | 'not-found' | 'private' | 'rate-limited' | 'network' | 'server',
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = 'SpotifyError';
  }
}

/** Subset of the Spotify Web API payloads we read. */
export interface ApiImage {
  url: string;
  width: number | null;
}
export interface ApiArtist {
  name: string;
}
export interface ApiAlbumSimple {
  id: string;
  name: string;
  release_date?: string;
  images?: ApiImage[];
  artists?: ApiArtist[];
}
export interface ApiTrack {
  id: string | null;
  name: string;
  duration_ms: number;
  artists: ApiArtist[];
  album?: ApiAlbumSimple;
  is_local?: boolean;
  type?: string;
}
export interface ApiPage<T> {
  items: T[];
  next: string | null;
  total: number;
}
export interface ApiPlaylist {
  id: string;
  name: string;
  description: string | null;
  images: ApiImage[];
  owner?: { display_name?: string | null };
  tracks?: ApiPage<{ track: ApiTrack | null }>;
}
export interface ApiAlbum extends ApiAlbumSimple {
  tracks: ApiPage<ApiTrack>;
}
