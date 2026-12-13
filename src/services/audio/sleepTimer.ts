import { useSleepStore } from '@/stores/sleepStore';
import { fadeOutAndPause } from './playbackService';

const FADE_MS = 5000;
let timeout: ReturnType<typeof setTimeout> | null = null;

function clearTimer() {
  if (timeout) clearTimeout(timeout);
  timeout = null;
}

export function cancelSleepTimer(): void {
  clearTimer();
  useSleepStore.setState({ endsAt: null, atEndOfTrack: false });
}

/** Fade out and pause after `minutes`. Replaces any running timer. */
export function startSleepTimer(minutes: number): void {
  clearTimer();
  const endsAt = Date.now() + minutes * 60_000;
  useSleepStore.setState({ endsAt, atEndOfTrack: false });
  timeout = setTimeout(() => {
    cancelSleepTimer();
    fadeOutAndPause(FADE_MS);
  }, Math.max(0, minutes * 60_000 - FADE_MS));
}

/** Pause once the current song ends (playbackService checks this flag). */
export function sleepAtEndOfTrack(): void {
  clearTimer();
  useSleepStore.setState({ endsAt: null, atEndOfTrack: true });
}
