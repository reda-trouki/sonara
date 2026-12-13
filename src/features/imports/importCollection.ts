import {
  addTracksToPlaylist,
  createPlaylist,
  findPlaylistByExternalId,
} from '@/services/database/playlistRepository';
import { saveTrack } from '@/services/database/trackRepository';
import type { ImportedCollection, ImportedTrack } from '@/services/spotify/types';
import { bumpLibrary } from '@/stores/libraryStore';
import type { Track } from '@/types';

export interface ImportResult {
  playlistId: string | null;
  /** Library tracks keyed by Spotify id, in collection order. */
  tracks: Map<string, Track>;
  created: number;
  existing: number;
}

/**
 * Saves the chosen tracks as metadata-only library entries (no audio) and,
 * for albums/playlists, a local playlist referencing them. Safe to re-run:
 * tracks match by Spotify id and the playlist by its external id.
 */
export async function saveImportedCollection(
  collection: ImportedCollection,
  selected: readonly ImportedTrack[],
): Promise<ImportResult> {
  const tracks = new Map<string, Track>();
  let created = 0;
  let existing = 0;

  for (const t of selected) {
    const saved = await saveTrack({
      title: t.title,
      artist: t.artist,
      album: t.album,
      artworkUri: t.artworkUri,
      duration: t.duration,
      source: 'spotify-meta',
      downloadStatus: 'none',
      externalId: `spotify:${t.spotifyId}`,
      albumReleaseDate: t.albumReleaseDate,
    });
    tracks.set(t.spotifyId, saved);
    if (Date.now() - saved.createdAt < 5000) created += 1;
    else existing += 1;
  }

  let playlistId: string | null = null;
  if (collection.type !== 'track') {
    const externalId = `spotify:${collection.type}:${collection.spotifyId}`;
    const found = await findPlaylistByExternalId('spotify', externalId);
    const playlist =
      found ??
      (await createPlaylist({
        name: collection.name,
        description: collection.description,
        artworkUri: collection.artworkUri,
        source: 'spotify',
        externalId,
      }));
    playlistId = playlist.id;
    await addTracksToPlaylist(playlist.id, [...tracks.values()].map((t) => t.id));
  }

  bumpLibrary();
  return { playlistId, tracks, created, existing };
}
