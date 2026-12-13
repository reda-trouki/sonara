import { isPlayable, playTracks } from '@/services/audio/playbackService';
import { usePlaybackStore } from '@/stores/playbackStore';
import { toast } from '@/stores/uiStore';
import type { Track } from '@/types';
import { press } from '@/utils/haptics';

/**
 * Plays `tracks` starting at `track`. Only tracks with a local audio file can
 * play; others are kept out of the queue, and the user is told why.
 */
export async function playFromList(tracks: readonly Track[], track: Track): Promise<void> {
  if (!isPlayable(track)) {
    toast.info('No audio on this device yet. Download it or import your own file.');
    return;
  }
  const playable = tracks.filter(isPlayable);
  const startIndex = playable.findIndex((t) => t.id === track.id);
  press();
  const ok = await playTracks(playable, { startIndex: Math.max(0, startIndex) });
  if (!ok) toast.error(usePlaybackStore.getState().error ?? 'Couldn’t start playback.');
}

export async function playAll(tracks: readonly Track[], shuffle: boolean): Promise<void> {
  const playable = tracks.filter(isPlayable);
  if (playable.length === 0) {
    toast.info('None of these tracks have audio on this device yet.');
    return;
  }
  press();
  await playTracks(playable, { shuffle, startIndex: shuffle ? Math.floor(Math.random() * playable.length) : 0 });
}
