import { create } from 'zustand';

export interface SleepState {
  /** Epoch ms when playback will fade out, or null. */
  endsAt: number | null;
  /** Stop when the current track finishes instead of at a time. */
  atEndOfTrack: boolean;
}

export const useSleepStore = create<SleepState>(() => ({ endsAt: null, atEndOfTrack: false }));
