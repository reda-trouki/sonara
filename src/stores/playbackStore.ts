import { create } from 'zustand';
import type { RepeatMode, Track } from '@/types';

/**
 * Low-frequency playback state. Components read this; only the
 * playbackService writes to it. Position/duration live in progressStore
 * because they update several times a second.
 */
export interface PlaybackState {
  /** Play order. When shuffle is on this is a shuffled copy of baseQueue. */
  queue: Track[];
  /** Original (unshuffled) order, used to restore when shuffle turns off. */
  baseQueue: Track[];
  index: number;
  isPlaying: boolean;
  isBuffering: boolean;
  isReady: boolean;
  shuffle: boolean;
  repeat: RepeatMode;
  /** Last user-facing playback problem, cleared on next successful play. */
  error: string | null;
}

export const usePlaybackStore = create<PlaybackState>(() => ({
  queue: [],
  baseQueue: [],
  index: -1,
  isPlaying: false,
  isBuffering: false,
  isReady: false,
  shuffle: false,
  repeat: 'off',
  error: null,
}));

export const selectCurrentTrack = (s: PlaybackState): Track | null => s.queue[s.index] ?? null;

export interface ProgressState {
  /** Seconds. */
  position: number;
  /** Seconds, 0 until the source reports it. */
  duration: number;
}

export const useProgressStore = create<ProgressState>(() => ({ position: 0, duration: 0 }));
