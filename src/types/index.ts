export type TrackSource = 'local-import' | 'download' | 'spotify-meta' | 'online' | 'device' | 'mock';

export type DownloadStatus =
  | 'none' // metadata only, no audio file
  | 'queued'
  | 'downloading'
  | 'paused'
  | 'failed'
  | 'downloaded';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  /** FK to Artist / Album rows, resolved when a track is saved. */
  artistId: string | null;
  albumId: string | null;
  artworkUri: string | null;
  /** Duration in seconds. */
  duration: number;
  localFilePath: string | null;
  source: TrackSource;
  downloadStatus: DownloadStatus;
  isFavorite: boolean;
  /** Licence of the audio when it came from an online catalogue, e.g. "CC BY 3.0". */
  licenseLabel: string | null;
  licenseUrl: string | null;
  createdAt: number;
  /** Optional Spotify track id, used for matching imported metadata. */
  externalId: string | null;
}

export type PlaylistSource = 'local' | 'spotify' | 'mock';

export interface Playlist {
  id: string;
  name: string;
  artworkUri: string | null;
  description: string | null;
  source: PlaylistSource;
  externalId: string | null;
  createdAt: number;
}

export interface PlaylistWithMeta extends Playlist {
  trackCount: number;
}

export interface Artist {
  id: string;
  name: string;
  artworkUri: string | null;
}

export interface ArtistWithMeta extends Artist {
  trackCount: number;
}

export interface Album {
  id: string;
  title: string;
  artistId: string | null;
  artistName: string | null;
  artworkUri: string | null;
  releaseDate: string | null;
}

export interface AlbumWithMeta extends Album {
  trackCount: number;
}

export interface PlaybackHistoryEntry {
  id: number;
  trackId: string;
  playedAt: number;
  playbackPosition: number;
}

export type RepeatMode = 'off' | 'all' | 'one';

export type ThemePreference = 'system' | 'dark' | 'light';

export type SortKey = 'recent' | 'title' | 'artist';
