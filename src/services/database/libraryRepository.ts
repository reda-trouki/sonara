import type { AlbumWithMeta, ArtistWithMeta, PlaybackHistoryEntry, Track } from '@/types';
import { getDb } from './db';
import {
  type AlbumRow,
  type ArtistRow,
  type TrackRow,
  toAlbum,
  toArtist,
  toTrack,
} from './schema/rows';

export async function listArtists(): Promise<ArtistWithMeta[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<ArtistRow>(
    `SELECT a.id, a.name, COALESCE(a.artworkUri, (SELECT t.artworkUri FROM Track t
        WHERE t.artistId = a.id AND t.artworkUri IS NOT NULL LIMIT 1)) AS artworkUri,
        (SELECT COUNT(*) FROM Track t WHERE t.artistId = a.id) AS trackCount
     FROM Artist a
     WHERE EXISTS (SELECT 1 FROM Track t WHERE t.artistId = a.id)
     ORDER BY a.name COLLATE NOCASE`,
  );
  return rows.map(toArtist);
}

export async function getArtist(id: string): Promise<ArtistWithMeta | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<ArtistRow>(
    `SELECT a.id, a.name, COALESCE(a.artworkUri, (SELECT t.artworkUri FROM Track t
        WHERE t.artistId = a.id AND t.artworkUri IS NOT NULL LIMIT 1)) AS artworkUri,
        (SELECT COUNT(*) FROM Track t WHERE t.artistId = a.id) AS trackCount
     FROM Artist a WHERE a.id = ?`,
    [id],
  );
  return row ? toArtist(row) : null;
}

export async function listAlbums(): Promise<AlbumWithMeta[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<AlbumRow>(
    `SELECT al.id, al.title, al.artistId, ar.name AS artistName, al.artworkUri, al.releaseDate,
        (SELECT COUNT(*) FROM Track t WHERE t.albumId = al.id) AS trackCount
     FROM Album al LEFT JOIN Artist ar ON ar.id = al.artistId
     WHERE EXISTS (SELECT 1 FROM Track t WHERE t.albumId = al.id)
     ORDER BY al.title COLLATE NOCASE`,
  );
  return rows.map(toAlbum);
}

export async function getAlbum(id: string): Promise<AlbumWithMeta | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<AlbumRow>(
    `SELECT al.id, al.title, al.artistId, ar.name AS artistName, al.artworkUri, al.releaseDate,
        (SELECT COUNT(*) FROM Track t WHERE t.albumId = al.id) AS trackCount
     FROM Album al LEFT JOIN Artist ar ON ar.id = al.artistId WHERE al.id = ?`,
    [id],
  );
  return row ? toAlbum(row) : null;
}

export async function getArtistTracks(artistId: string): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    'SELECT * FROM Track WHERE artistId = ? ORDER BY album COLLATE NOCASE, title COLLATE NOCASE',
    [artistId],
  );
  return rows.map(toTrack);
}

export async function getArtistAlbums(artistId: string): Promise<AlbumWithMeta[]> {
  const all = await listAlbums();
  return all.filter((a) => a.artistId === artistId);
}

export async function getAlbumTracks(albumId: string): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    'SELECT * FROM Track WHERE albumId = ? ORDER BY createdAt ASC, title COLLATE NOCASE',
    [albumId],
  );
  return rows.map(toTrack);
}

/* ---------- Playback history ---------- */

export async function recordPlay(trackId: string, playbackPosition = 0): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO PlaybackHistory (trackId, playedAt, playbackPosition) VALUES (?, ?, ?)',
    [trackId, Date.now(), playbackPosition],
  );
  // Keep the table bounded.
  await db.runAsync(
    `DELETE FROM PlaybackHistory WHERE id NOT IN
       (SELECT id FROM PlaybackHistory ORDER BY playedAt DESC LIMIT 500)`,
  );
}

export async function updateLastPosition(trackId: string, playbackPosition: number): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE PlaybackHistory SET playbackPosition = ?
     WHERE id = (SELECT id FROM PlaybackHistory WHERE trackId = ? ORDER BY playedAt DESC LIMIT 1)`,
    [playbackPosition, trackId],
  );
}

/** Most recent distinct tracks, newest first. */
export async function getRecentlyPlayed(limit = 12): Promise<Track[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT t.* FROM Track t
     JOIN (SELECT trackId, MAX(playedAt) AS last FROM PlaybackHistory GROUP BY trackId) h
       ON h.trackId = t.id
     ORDER BY h.last DESC LIMIT ?`,
    [limit],
  );
  return rows.map(toTrack);
}

export async function getLastPlayed(): Promise<{ track: Track; position: number } | null> {
  const db = await getDb();
  const entry = await db.getFirstAsync<{
    id: number;
    trackId: string;
    playedAt: number;
    playbackPosition: number;
  }>('SELECT * FROM PlaybackHistory ORDER BY playedAt DESC LIMIT 1');
  if (!entry) return null;
  const row = await db.getFirstAsync<TrackRow>('SELECT * FROM Track WHERE id = ?', [entry.trackId]);
  if (!row) return null;
  return { track: toTrack(row), position: entry.playbackPosition };
}

export async function clearHistory(): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM PlaybackHistory');
}

export type { PlaybackHistoryEntry };

/* ---------- Search ---------- */

export interface SearchResults {
  tracks: Track[];
  artists: ArtistWithMeta[];
  albums: AlbumWithMeta[];
}

export async function searchLibrary(query: string): Promise<SearchResults> {
  const q = query.trim();
  if (!q) return { tracks: [], artists: [], albums: [] };
  const like = `%${q}%`;
  const db = await getDb();

  const [trackRows, artists, albums] = await Promise.all([
    db.getAllAsync<TrackRow>(
      `SELECT * FROM Track WHERE title LIKE ? OR artist LIKE ? OR IFNULL(album,'') LIKE ?
       ORDER BY title COLLATE NOCASE LIMIT 50`,
      [like, like, like],
    ),
    listArtists(),
    listAlbums(),
  ]);

  const lc = q.toLowerCase();
  return {
    tracks: trackRows.map(toTrack),
    artists: artists.filter((a) => a.name.toLowerCase().includes(lc)),
    albums: albums.filter(
      (a) => a.title.toLowerCase().includes(lc) || (a.artistName ?? '').toLowerCase().includes(lc),
    ),
  };
}
