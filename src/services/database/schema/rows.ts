import type {
  Album,
  AlbumWithMeta,
  ArtistWithMeta,
  DownloadStatus,
  Playlist,
  PlaylistSource,
  PlaylistWithMeta,
  Track,
  TrackSource,
} from '@/types';

/** Raw SQLite row shapes. Booleans are 0/1 integers. */
export interface TrackRow {
  id: string;
  title: string;
  artist: string;
  album: string | null;
  artistId: string | null;
  albumId: string | null;
  artworkUri: string | null;
  duration: number;
  localFilePath: string | null;
  source: string;
  downloadStatus: string;
  isFavorite: number;
  externalId: string | null;
  licenseLabel: string | null;
  licenseUrl: string | null;
  createdAt: number;
}

export interface PlaylistRow {
  id: string;
  name: string;
  artworkUri: string | null;
  description: string | null;
  source: string;
  externalId: string | null;
  createdAt: number;
  trackCount?: number;
}

export interface ArtistRow {
  id: string;
  name: string;
  artworkUri: string | null;
  trackCount: number;
}

export interface AlbumRow {
  id: string;
  title: string;
  artistId: string | null;
  artistName: string | null;
  artworkUri: string | null;
  releaseDate: string | null;
  trackCount: number;
}

export function toTrack(row: TrackRow): Track {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    artistId: row.artistId,
    albumId: row.albumId,
    artworkUri: row.artworkUri,
    duration: row.duration,
    localFilePath: row.localFilePath,
    source: row.source as TrackSource,
    downloadStatus: row.downloadStatus as DownloadStatus,
    isFavorite: row.isFavorite === 1,
    externalId: row.externalId,
    licenseLabel: row.licenseLabel,
    licenseUrl: row.licenseUrl,
    createdAt: row.createdAt,
  };
}

export function toPlaylist(row: PlaylistRow): PlaylistWithMeta {
  const base: Playlist = {
    id: row.id,
    name: row.name,
    artworkUri: row.artworkUri,
    description: row.description,
    source: row.source as PlaylistSource,
    externalId: row.externalId,
    createdAt: row.createdAt,
  };
  return { ...base, trackCount: row.trackCount ?? 0 };
}

export function toArtist(row: ArtistRow): ArtistWithMeta {
  return { id: row.id, name: row.name, artworkUri: row.artworkUri, trackCount: row.trackCount };
}

export function toAlbum(row: AlbumRow): AlbumWithMeta {
  const base: Album = {
    id: row.id,
    title: row.title,
    artistId: row.artistId,
    artistName: row.artistName,
    artworkUri: row.artworkUri,
    releaseDate: row.releaseDate,
  };
  return { ...base, trackCount: row.trackCount };
}
