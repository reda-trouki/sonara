import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ThemePreference } from '@/types';

export interface SettingsState {
  theme: ThemePreference;
  haptics: boolean;
  /** Playback speed multiplier, applied to every track. */
  playbackRate: number;
  /** Restore the last queue (paused) when the app opens. */
  restoreQueueOnLaunch: boolean;
  /** Max simultaneous downloads. */
  maxConcurrentDownloads: number;
  wifiOnlyDownloads: boolean;
  /** Recent search strings, newest first. */
  recentSearches: string[];
  /** Show music already on the phone (Android). 'ask' = not decided yet. */
  deviceMusic: 'ask' | 'on' | 'off';
  /** Device tracks the user removed from the library; scans skip them. */
  hiddenDeviceIds: string[];

  setTheme: (theme: ThemePreference) => void;
  setHaptics: (enabled: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  setRestoreQueueOnLaunch: (enabled: boolean) => void;
  setMaxConcurrentDownloads: (count: number) => void;
  setWifiOnlyDownloads: (enabled: boolean) => void;
  setDeviceMusic: (mode: 'ask' | 'on' | 'off') => void;
  hideDeviceTrack: (externalId: string) => void;
  addRecentSearch: (query: string) => void;
  removeRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
}

const MAX_RECENT = 8;

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      theme: 'dark',
      haptics: true,
      playbackRate: 1,
      restoreQueueOnLaunch: true,
      maxConcurrentDownloads: 2,
      wifiOnlyDownloads: false,
      recentSearches: [],
      deviceMusic: 'ask',
      hiddenDeviceIds: [],

      setTheme: (theme) => set({ theme }),
      setHaptics: (haptics) => set({ haptics }),
      setPlaybackRate: (playbackRate) => set({ playbackRate }),
      setRestoreQueueOnLaunch: (restoreQueueOnLaunch) => set({ restoreQueueOnLaunch }),
      setMaxConcurrentDownloads: (count) =>
        set({ maxConcurrentDownloads: Math.min(4, Math.max(1, Math.round(count))) }),
      setWifiOnlyDownloads: (wifiOnlyDownloads) => set({ wifiOnlyDownloads }),
      setDeviceMusic: (deviceMusic) => set({ deviceMusic }),
      hideDeviceTrack: (externalId) =>
        set((s) => (s.hiddenDeviceIds.includes(externalId) ? s : { hiddenDeviceIds: [...s.hiddenDeviceIds, externalId] })),
      addRecentSearch: (query) =>
        set((s) => {
          const q = query.trim();
          if (!q) return s;
          const next = [q, ...s.recentSearches.filter((r) => r.toLowerCase() !== q.toLowerCase())];
          return { recentSearches: next.slice(0, MAX_RECENT) };
        }),
      removeRecentSearch: (query) =>
        set((s) => ({ recentSearches: s.recentSearches.filter((r) => r !== query) })),
      clearRecentSearches: () => set({ recentSearches: [] }),
    }),
    {
      name: 'sonara.settings.v1',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        theme: s.theme,
        haptics: s.haptics,
        playbackRate: s.playbackRate,
        restoreQueueOnLaunch: s.restoreQueueOnLaunch,
        maxConcurrentDownloads: s.maxConcurrentDownloads,
        wifiOnlyDownloads: s.wifiOnlyDownloads,
        recentSearches: s.recentSearches,
        deviceMusic: s.deviceMusic,
        hiddenDeviceIds: s.hiddenDeviceIds,
      }),
    },
  ),
);
