import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { selectCurrentTrack, usePlaybackStore } from '@/stores/playbackStore';
import { layout } from '@/theme';

/** Bottom padding scroll content needs to clear the tab bar and (if shown) the mini player. */
export function useTabContentInset(): number {
  const insets = useSafeAreaInsets();
  const hasTrack = usePlaybackStore((s) => selectCurrentTrack(s) !== null);
  return insets.bottom + layout.tabBarGap + layout.tabBarHeight + (hasTrack ? layout.miniPlayerHeight + 8 : 0) + 24;
}
