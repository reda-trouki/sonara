import { Pause, Play } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { router } from 'expo-router';
import { GlassView } from '@/components/glass/GlassView';
import { Artwork } from '@/components/music/Artwork';
import { Text } from '@/components/ui/Text';
import { togglePlay } from '@/services/audio/playbackService';
import { selectCurrentTrack, usePlaybackStore, useProgressStore } from '@/stores/playbackStore';
import { useColors, layout } from '@/theme';
import { floatingShadow } from './floatingShadow';
import { press } from '@/utils/haptics';

/** Thin progress line, isolated so only it re-renders on every tick. */
function ProgressLine() {
  const colors = useColors();
  const ratio = useProgressStore((s) => (s.duration > 0 ? Math.min(1, s.position / s.duration) : 0));
  return (
    <View className="absolute inset-x-4 bottom-1.5 h-[3px] overflow-hidden rounded-full" style={{ backgroundColor: colors.glassBorder }}>
      <View style={{ width: `${ratio * 100}%`, height: 3, backgroundColor: colors.accent }} />
    </View>
  );
}

export function MiniPlayer() {
  const colors = useColors();
  const track = usePlaybackStore(selectCurrentTrack);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  if (!track) return null;

  return (
    <Animated.View
      entering={FadeInDown.duration(200)}
      exiting={FadeOutDown.duration(160)}
      style={[{ height: layout.miniPlayerHeight, borderRadius: 20 }, floatingShadow]}
    >
      <GlassView radius={20} tone="strong" intensity={60} style={{ flex: 1 }}>
      <Pressable
        onPress={() => router.push('/player')}
        accessibilityRole="button"
        accessibilityLabel={`Now playing: ${track.title} by ${track.artist}. Open player`}
        className="flex-1 flex-row items-center gap-3 pl-2.5 pr-1 active:opacity-90"
      >
        <Artwork uri={track.artworkUri} seed={track.album ?? track.title} size={44} radius={8} />
        <View className="flex-1">
          <Text variant="body" weight="semibold" numberOfLines={1}>
            {track.title}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {track.artist}
          </Text>
        </View>
        <Pressable
          onPress={() => {
            press();
            togglePlay();
          }}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          className="h-12 w-12 items-center justify-center active:opacity-60"
        >
          {isPlaying ? (
            <Pause size={24} color={colors.foreground} fill={colors.foreground} />
          ) : (
            <Play size={24} color={colors.foreground} fill={colors.foreground} />
          )}
        </Pressable>
      </Pressable>
      <ProgressLine />
      </GlassView>
    </Animated.View>
  );
}
