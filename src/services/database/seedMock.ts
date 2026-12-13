import { MOCK_PLAYLIST_NAME, MOCK_TRACKS } from '@/data/mockData';
import { getDb } from './db';
import { addTracksToPlaylist, createPlaylist } from './playlistRepository';
import { saveTrack } from './trackRepository';

export async function seedMockLibrary(): Promise<number> {
  const tracks = [];
  for (const m of MOCK_TRACKS) {
    tracks.push(
      await saveTrack({
        title: m.title,
        artist: m.artist,
        album: m.album,
        duration: m.duration,
        source: 'mock',
        downloadStatus: 'none',
        externalId: `mock:${m.artist}:${m.title}`,
      }),
    );
  }
  const playlist = await createPlaylist({ name: MOCK_PLAYLIST_NAME, source: 'mock' });
  await addTracksToPlaylist(playlist.id, tracks.map((t) => t.id));
  return tracks.length;
}

export async function removeMockLibrary(): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM Playlist WHERE source = 'mock'");
  await db.runAsync("DELETE FROM Track WHERE source = 'mock'");
}
