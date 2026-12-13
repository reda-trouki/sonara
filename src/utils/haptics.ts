import * as Haptics from 'expo-haptics';
import { useSettingsStore } from '@/stores/settingsStore';

const enabled = () => useSettingsStore.getState().haptics;

/** Light tick: taps on controls, tab changes, selection toggles. */
export function tap(): void {
  if (enabled()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** Medium: play/pause, committing a drag. */
export function press(): void {
  if (enabled()) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

/** Continuous selection ticks while scrubbing or reordering. */
export function tick(): void {
  if (enabled()) void Haptics.selectionAsync();
}

export function success(): void {
  if (enabled()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function warning(): void {
  if (enabled()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
}

export function error(): void {
  if (enabled()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}
