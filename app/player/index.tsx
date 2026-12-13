import { router } from 'expo-router';
import {
  ChevronDown,
  Heart,
  MicVocal,
  MoreVertical,
  Timer,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from 'lucide-react-native';
import { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { ArtworkRing } from '@/components/player/ArtworkRing';
import { LinearGradient } from 'expo-linear-gradient';
import { Artwork } from '@/components/music/Artwork';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { Text } from '@/components/ui/Text';
import { toggleFavorite } from '@/features/library/actions';
import {
  cycleRepeat,
  next,
  playQueueIndex,
  previous,
  setShuffle,
  togglePlay,
} from '@/services/audio/playbackService';
import { selectCurrentTrack, usePlaybackStore } from '@/stores/playbackStore';
import { useSleepStore } from '@/stores/sleepStore';
import { useColors } from '@/theme';
import { formatDuration, hashHue } from '@/utils/format';
import { press } from '@/utils/haptics';

export default function NowPlayingScreen() {
  const colors = useColors();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [ringArea, setRingArea] = useState({ w: 0, h: 0 });
  const track = usePlaybackStore(selectCurrentTrack);
  const queue = usePlaybackStore((s) => s.queue);
  const index = usePlaybackStore((s) => s.index);
  const isPlaying = usePlaybackStore((s) => s.isPlaying);
  const isBuffering = usePlaybackStore((s) => s.isBuffering);
  const shuffle = usePlaybackStore((s) => s.shuffle);
  const repeat = usePlaybackStore((s) => s.repeat);
  const error = usePlaybackStore((s) => s.error);
  const sleepActive = useSleepStore((s) => s.endsAt !== null || s.atEndOfTrack);

  if (!track) {
    return (
      <Screen>
        <View className="px-2 pt-1">
          <IconButton icon={ChevronDown} label="Close player" onPress={() => router.back()} />
        </View>
        <EmptyState
          icon={Music2}
          title="Nothing playing"
          description="Pick a downloaded or imported track from your library to start listening."
          actionLabel="Open library"
          onAction={() => router.replace('/library')}
        />
      </Screen>
    );
  }

  const ringSize = Math.max(
    200,
    Math.min(width - 40, 360, ringArea.h > 0 ? ringArea.h : 360),
  );
  const upcoming = queue.slice(index + 1, index + 3);

  return (
    <Screen>
      {/* Quiet wash of the artwork's hue, fading to the base colour (muted, not neon). */}
      <LinearGradient
        pointerEvents="none"
        colors={[`hsla(${hashHue(track.album ?? track.title)}, 28%, 24%, 0.55)`, 'rgba(0,0,0,0)']}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '55%' }}
      />
      <View className="h-12 flex-row items-center justify-between px-2">
        <IconButton icon={ChevronDown} label="Close player" onPress={() => router.back()} />
        <View className="h-1 w-10 rounded-full bg-border" />
        <View className="flex-row">
          <IconButton
            icon={Timer}
            label={sleepActive ? 'Playback tools, sleep timer on' : 'Playback tools'}
            tone={sleepActive ? 'accent' : 'default'}
            onPress={() => router.push('/sheets/player-tools')}
          />
          <IconButton
            icon={MoreVertical}
            label="Track options"
            onPress={() => router.push({ pathname: '/sheets/track-actions', params: { trackId: track.id } })}
          />
        </View>
      </View>

      <View className="flex-row items-start px-6 pt-2">
        <View className="flex-1 pr-3">
          <Text variant="display" numberOfLines={1} accessibilityRole="header">
            {track.title}
          </Text>
          <Text variant="body" weight="medium" numberOfLines={1} className="text-muted">
            {track.artist}
          </Text>
        </View>
        <IconButton icon={MicVocal} label="Lyrics" tone="muted" onPress={() => router.push('/lyrics')} />
        <IconButton
          icon={Heart}
          label={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          tone={track.isFavorite ? 'accent' : 'muted'}
          onPress={() => void toggleFavorite(track)}
        />
      </View>
      {error ? (
        <Text variant="label" className="px-6 text-danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : null}

      <View
        className="flex-1 items-center justify-center"
        onLayout={(e) => setRingArea({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height - 16 })}
      >
        <ArtworkRing size={ringSize} uri={track.artworkUri} seed={track.album ?? track.title} />
      </View>

      <View className="flex-row items-center justify-between px-8 pb-2 pt-1">
        <IconButton
          icon={Shuffle}
          label={shuffle ? 'Shuffle on' : 'Shuffle off'}
          tone={shuffle ? 'accent' : 'muted'}
          onPress={() => setShuffle(!shuffle)}
        />
        <IconButton icon={SkipBack} label="Previous track" size={26} onPress={() => void previous()} />
        <Pressable
          onPress={() => {
            press();
            togglePlay();
          }}
          accessibilityRole="button"
          accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          className="h-[72px] w-[72px] items-center justify-center rounded-full bg-foreground active:opacity-80"
        >
          {isBuffering && !isPlaying ? null : isPlaying ? (
            <Pause size={30} color={colors.background} fill={colors.background} />
          ) : (
            <Play size={30} color={colors.background} fill={colors.background} style={{ marginLeft: 3 }} />
          )}
        </Pressable>
        <IconButton icon={SkipForward} label="Next track" size={26} onPress={() => void next()} />
        <IconButton
          icon={repeat === 'one' ? Repeat1 : Repeat}
          label={`Repeat ${repeat}`}
          tone={repeat === 'off' ? 'muted' : 'accent'}
          onPress={() => cycleRepeat()}
        />
      </View>

      <View className="px-6 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
        <View className="flex-row items-center justify-between">
          <Text variant="title">Next songs</Text>
          <Pressable
            onPress={() => router.push('/queue')}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel="Open queue"
            className="min-h-11 justify-center active:opacity-60"
          >
            <Text variant="label" weight="semibold" className="text-accent-soft">Queue</Text>
          </Pressable>
        </View>
        {upcoming.length === 0 ? (
          <Text variant="label" className="py-3">Nothing queued after this song.</Text>
        ) : (
          upcoming.map((t, i) => (
            <Pressable
              key={`${t.id}:${i}`}
              onPress={() => void playQueueIndex(index + 1 + i)}
              accessibilityRole="button"
              accessibilityLabel={`Play ${t.title} by ${t.artist}`}
              className="h-14 flex-row items-center gap-3 active:opacity-70"
            >
              <Artwork uri={t.artworkUri} seed={t.album ?? t.title} size={44} radius={10} />
              <View className="flex-1">
                <Text variant="body" weight="medium" numberOfLines={1}>{t.title}</Text>
                <Text variant="caption" numberOfLines={1}>{t.artist}</Text>
              </View>
              <Text variant="caption" className="tabular-nums">{formatDuration(t.duration)}</Text>
            </Pressable>
          ))
        )}
      </View>
    </Screen>
  );
}
