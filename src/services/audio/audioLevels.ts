import { makeMutable } from 'react-native-reanimated';
import { spectrum } from '@/utils/spectrum';

/** Bands in the analyser. The ring mirrors them left/right, so it draws 2x this many points. */
export const WAVE_BANDS = 48;

/** Smoothed 0-1 level per band. Read from worklets to draw the waveform ring. */
export const levels = makeMutable<number[]>(new Array<number>(WAVE_BANDS).fill(0));
/** 0-1 kick/bass punch above its recent average. Drives the artwork pulse. */
export const pulse = makeMutable(0);

let current = new Array<number>(WAVE_BANDS).fill(0);
let fast = 0;
let slow = 0;
let relaxTimer: ReturnType<typeof setInterval> | null = null;

export function cancelRelax(): void {
  if (relaxTimer) clearInterval(relaxTimer);
  relaxTimer = null;
}

/** Feed one block of PCM samples from the audio player. */
export function pushSample(channels: readonly { frames: readonly number[] }[]): void {
  const result = spectrum(channels, WAVE_BANDS);
  if (!result) return;
  cancelRelax();

  // Fast attack, slow release: bars jump on a hit and fall back smoothly.
  current = current.map((prev, i) => {
    const v = result.bands[i] ?? 0;
    return v > prev ? prev + (v - prev) * 0.7 : prev * 0.9;
  });
  levels.value = current;

  const bassNow = ((result.bands[0] ?? 0) + (result.bands[1] ?? 0) + (result.bands[2] ?? 0) + (result.bands[3] ?? 0)) / 4;
  fast = bassNow > fast ? bassNow : fast * 0.85;
  slow += (bassNow - slow) * 0.04;
  pulse.value = Math.min(1, Math.max(0, (fast - slow) * 3));
}

/** Ease everything back to rest (paused, stopped, or no sample source). */
export function relaxLevels(): void {
  cancelRelax();
  relaxTimer = setInterval(() => {
    current = current.map((x) => x * 0.8);
    fast *= 0.8;
    slow *= 0.8;
    levels.value = current;
    pulse.value = pulse.value * 0.8;
    if (Math.max(...current) < 0.01 && pulse.value < 0.01) {
      current = new Array<number>(WAVE_BANDS).fill(0);
      levels.value = current;
      pulse.value = 0;
      cancelRelax();
    }
  }, 33);
}
