import { createAudioPlayer } from 'expo-audio';

/**
 * Reads a file's duration by loading it into a throwaway player (never plays).
 * Returns 0 if the duration cannot be determined within the timeout.
 */
export function probeDuration(uri: string, timeoutMs = 5000): Promise<number> {
  return new Promise((resolve) => {
    const probe = createAudioPlayer({ uri }, { updateInterval: 100 });
    let settled = false;

    const finish = (value: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      subscription.remove();
      probe.remove();
      resolve(value);
    };

    const subscription = probe.addListener('playbackStatusUpdate', (status) => {
      if (status.isLoaded && status.duration > 0) finish(status.duration);
    });
    const timer = setTimeout(() => finish(0), timeoutMs);
  });
}
