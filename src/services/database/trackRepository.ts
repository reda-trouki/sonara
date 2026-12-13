import type { DownloadStatus, SortKey, Track, TrackSource } from '@/types';
import { createId } from '@/utils/format';
import { getDb } from './db';
import { type TrackRow, toTrack } from './schema/rows';

export interface NewTrack {
  id?: string;
  title: string;
  artist: string;
  album?: string | null;
  artworkUri?: string | null;
  duration?: number;
  localFilePath?: string | null;
  source: TrackSource;
  downloadStatus?: DownloadStatus;
  isFavorite?: boolean;
  externalId?: string | null;
  albumReleaseDate?: string | null;
  licenseLabel?: string | null;
  licenseUrl?: string | null;
}

const slug = (value: string) =>
  value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'unknown';

export const artistIdFor = (name: string) => `artist_${slug(name)}`;
export const albumIdFor = (artist: string, title: string) => `album_${slug(artist)}_${slug(title)}`;

const ORDER: Record<SortKey, string> = {
  recent: 'createdAt DESC',
  title: 'title COLLATE NOCASE ASC',
  artist: 'artist COLLATE NOCASE ASC, title COLLATE NOCASE ASC',
};

export interface TrackQuery {
  sort?: SortKey;
  statuses?: DownloadStatus[];
  favoritesOnly?: boolean;
  /** Only tracks that have a playable local file. */
  playableOnly?: boolean;
  search?: string;
  limit?: number;
}

/**
 * Inserts a track and its artist/album rows. If a track with the same
 * externalId (or same title+artist+album) exists, returns it instead so
 * imports never create duplicates.
 */
export async function saveTrack(input: NewTrack): Promise<Track> {
  const db = await getDb();

  if (input.externalId) {
    const existing = await db.getFirstAsync<TrackRow>('SELECT * FROM Track WHERE externalId = ?', [
      input.externalId,
    ]);
    if (existing) return toTrack(existing);
  }
  const dup = await db.getFirstAsync<TrackRow>(
    `SELECT * FROM Track WHERE title = ? COLLATE NOCASE AND artist = ? COLLATE NOCASE
       AND IFNULL(album,'') = ? COLLATE NOCASE LIMIT 1`,
    [input.title, input.artist, input.album ?? ''],
  );
  if (dup) return toTrack(dup);

  const id = input.id ?? createId('trk');
  const artistId = artistIdFor(input.artist);
  const albumId = input.album ? albumIdFor(input.artist, input.album) : null;
  const createdAt = Date.now();

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('INSERT OR IGNORE INTO Artist (id, name, artworkUri) VALUES (?, ?, ?)', [
      artistId,
      input.artist,
      input.artworkUri ?? null,
    ]);
    if (albumId && input.album) {
      await txn.runAsync(
        'INSERT OR IGNORE INTO Album (id, title, artistId, artworkUri, releaseDate) VALUES (?, ?, ?, ?, ?)',
        [albumId, input.album, artistId, input.artworkUri ?? null, input.albumReleaseDate ?? null],
      );
    }
    await txn.runAsync(
      `INSERT INTO Track (id, title, artist, album, artistId, albumId, artworkUri, duration,
         localFilePath, source, downloadStatus, isFavorite, externalId, licenseLabel, licenseUrl, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        input.title,
        input.artist,
        input.album ?? null,
        artistId,
        albumId,
        input.artworkUri ?? null,
        input.duration ?? 0,
        input.localFilePath ?? null,
        input.source,
        input.downloadStatus ?? 'none',
        input.isFavorite ? 1 : 0,
        input.externalId ?? null,
        input.licenseLabel ?? null,
        input.licenseUrl ?? null,
        createdAt,
      ],
    );
  });

  const row = await db.getFirstAsync<TrackRow>('SELECT * FROM Track WHERE id = ?', [id]);
  if (!row) throw new Error('Track insert did not persist');
  return toTrack(row);
}

export async function getTrack(id: string): Promise<Track | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<TrackRow>('SELECT * FROM Track WHERE id = ?', [id]);
  return row ? toTrack(row) : null;
}

/** Returns tracks in the same order as `ids`, skipping missing ones. */
export async function getTracksByIds(ids: readonly string[]): Promise<Track[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  const placeholders = ids.map(() => '?').join(',');
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT * FROM Track WHERE id IN (${placeholders})`,
    [...ids],
  );
  const byId = new Map(rows.map((r) => [r.id, toTrack(r)]));
  return ids.map((id) => byId.get(id)).filter((t): t is Track => t !== undefined);
}

export async function listTracks(query: TrackQuery = {}): Promise<Track[]> {
  const db = await getDb();
  const where: string[] = [];
  const params: (string | number)[] = [];

  if (query.statuses?.length) {
    where.push(`downloadStatus IN (${query.statuses.map(() => '?').join(',')})`);
    params.push(...query.statuses);
  }
  if (query.favoritesOnly) where.push('isFavorite = 1');
  if (query.playableOnly) where.push("localFilePath IS NOT NULL AND downloadStatus = 'downloaded'");
  if (query.search?.trim()) {
    where.push('(title LIKE ? OR artist LIKE ? OR IFNULL(album,\'\') LIKE ?)');
    const like = `%${query.search.trim()}%`;
    params.push(like, like, like);
  }

  const sql = `SELECT * FROM Track ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY ${ORDER[query.sort ?? 'recent']} ${query.limit ? `LIMIT ${Math.floor(query.limit)}` : ''}`;
  const rows = await db.getAllAsync<TrackRow>(sql, params);
  return rows.map(toTrack);
}

export async function setFavorite(id: string, isFavorite: boolean): Promise<void> {
  const db = await getDb();
  await db.runAsync('UPDATE Track SET isFavorite = ? WHERE id = ?', [isFavorite ? 1 : 0, id]);
}

export async function updateDownloadState(
  id: string,
  patch: { status: DownloadStatus; localFilePath?: string | null; duration?: number },
): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `UPDATE Track SET downloadStatus = ?,
       localFilePath = COALESCE(?, localFilePath),
       duration = CASE WHEN ? > 0 THEN ? ELSE duration END
     WHERE id = ?`,
    [patch.status, patch.localFilePath ?? null, patch.duration ?? 0, patch.duration ?? 0, id],
  );
}

export async function clearLocalFile(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    "UPDATE Track SET localFilePath = NULL, downloadStatus = 'none' WHERE id = ?",
    [id],
  );
}

export async function deleteTrack(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM Track WHERE id = ?', [id]);
}

export async function countTracks(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM Track');
  return row?.n ?? 0;
}

/** externalIds of every stored track whose id starts with `prefix` (e.g. "device:"). */
export async function listExternalIds(prefix: string): Promise<Set<string>> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ externalId: string }>(
    'SELECT externalId FROM Track WHERE externalId LIKE ?',
    [`${prefix}%`],
  );
  return new Set(rows.map((r) => r.externalId));
}
