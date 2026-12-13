import { useSettingsStore } from '@/stores/settingsStore';
import { clearLocalFile, deleteTrack, setFavorite } from '@/services/database/trackRepository';
import { deleteFileIfExists } from '@/services/storage/fileStorage';
import { syncTrack } from '@/services/audio/playbackService';
import { bumpLibrary } from '@/stores/libraryStore';
import type { Track } from '@/types';

export async function toggleFavorite(track: Track): Promise<boolean> {
  const next = !track.isFavorite;
  await setFavorite(track.id, next);
  syncTrack(track.id, { isFavorite: next });
  bumpLibrary();
  return next;
}

/** Removes the audio file but keeps the track's metadata (so it can be re-downloaded). */
export async function removeDownload(track: Track): Promise<void> {
  // Music that lives on the phone is the user's own file: never delete it.
  if (track.source === 'device') return;
  deleteFileIfExists(track.localFilePath);
  await clearLocalFile(track.id);
  syncTrack(track.id, { localFilePath: null, downloadStatus: 'none' });
  bumpLibrary();
}

/** Removes the track entirely, including its audio file. */
export async function removeTrackFromLibrary(track: Track): Promise<void> {
  if (track.source === 'device') {
    // Only forget it in Sonara; the file stays on the phone and later scans skip it.
    if (track.externalId) useSettingsStore.getState().hideDeviceTrack(track.externalId);
  } else {
    deleteFileIfExists(track.localFilePath);
  }
  await deleteTrack(track.id);
  bumpLibrary();
}
