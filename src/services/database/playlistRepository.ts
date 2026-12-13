import type { PlaylistSource, PlaylistWithMeta, Track } from '@/types';
import { VINYL_PREFIX } from '@/components/music/VinylArt';
import { createId } from '@/utils/format';
import { getDb } from './db';
import { type PlaylistRow, type TrackRow, toPlaylist, toTrack } from './schema/rows';

const WITH_COUNT = `
  SELECT p.*, (SELECT COUNT(*) FROM PlaylistTrack pt WHERE pt.playlistId = p.id) AS trackCount
  FROM Playlist p`;

export async function listPlaylists(): Promise<PlaylistWithMeta[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<PlaylistRow>(`${WITH_COUNT} ORDER BY p.createdAt DESC`);
  return rows.map(toPlaylist);
}

export async function getPlaylist(id: string): Promise<PlaylistWithMeta | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<PlaylistRow>(`${WITH_COUNT} WHERE p.id = ?`, [id]);
  return row ? toPlaylist(row) : null;
}

export async function findPlaylistByExternalId(
  source: PlaylistSource,
  externalId: string,
): Promise<PlaylistWithMeta | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<PlaylistRow>(
    `${WITH_COUNT} WHERE p.source = ? AND p.externalId = ?`,
    [source, externalId],
  );
  return row ? toPlaylist(row) : null;
}

export async function createPlaylist(input: {
  name: string;
  description?: string | null;
  artworkUri?: string | null;
  source?: PlaylistSource;
  externalId?: string | null;
}): Promise<PlaylistWithMeta> {
  const db = await getDb();
  const id = createId('pl');
  const createdAt = Date.now();
  await db.runAsync(
    `INSERT INTO Playlist (id, name, artworkUri, description, source, externalId, createdAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.name.trim(),
      input.artworkUri ?? `${VINYL_PREFIX}${id}`,
      input.description ?? null,
      input.source ?? 'local',
      input.externalId ?? null,
      createdAt,
    ],
  );
  const created = await getPlaylist(id);
  if (!created) throw new Error('Playlist insert did not persist');
  return created;
}

export async function renamePlaylist(id: string, name: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE Playlist SET name = ? WHERE id = ?', [name.trim(), id]);
}

export async function deletePlaylist(id: string): Promise<void> {
  const db = await getDb();
  // PlaylistTrack rows go with it via ON DELETE CASCADE; tracks are kept.
  await db.runAsync('DELETE FROM Playlist WHERE id = ?', [id]);
}

/** Appends tracks, skipping ones already in the playlist. Returns how many were added. */
export async function addTracksToPlaylist(
  playlistId: string,
  trackIds: readonly string[],
): Promise<number> {
  if (trackIds.length === 0) return 0;
  const db = await getDb();
  let added = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const last = await txn.getFirstAsync<{ maxPos: number | null }>(
      'SELECT MAX(position) AS maxPos FROM PlaylistTrack WHERE playlistId = ?',
      [playlistId],
    );
    let position = (last?.maxPos ?? -1) + 1;
    for (const trackId of trackIds) {
      const res = await txn.runAsync(
        'INSERT OR IGNORE INTO PlaylistTrack (playlistId, trackId, position) VALUES (?, ?, ?)',
        [playlistId, trackId, position],
      );
      if (res.changes > 0) {
        position += 1;
        added += 1;
      }
    }
  });
  return added;
}

export async function removeTrackFromPlaylist(playlistId: string, trackId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM PlaylistTrack WHERE playlistId = ? AND trackId = ?', [
    playlistId,
    trackId,
  ]);
}

export async function getPlaylistTracks(playlistId: string): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.* FROM PlaylistTrack pt JOIN Track t ON t.id = pt.trackId
     WHERE pt.playlistId = ? ORDER BY pt.position ASC`,
    [playlistId],
  );
  return rows.map(toTrack);
}

/** Up to four artwork URIs for a collage-free cover fallback. */
export async function getPlaylistCoverUris(playlistId: string): Promise<string[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ artworkUri: string }>(
    `SELECT DISTINCT t.artworkUri AS artworkUri FROM PlaylistTrack pt JOIN Track t ON t.id = pt.trackId
     WHERE pt.playlistId = ? AND t.artworkUri IS NOT NULL ORDER BY pt.position ASC LIMIT 4`,
    [playlistId],
  );
  return rows.map((r) => r.artworkUri);
}
