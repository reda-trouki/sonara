import { Cloud, CloudOff, Download, Heart, MoreHorizontal } from 'lucide-react-native';
import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { isPlayable } from '@/services/audio/playbackService';
import { selectCurrentTrack, usePlaybackStore } from '@/stores/playbackStore';
import { useColors } from '@/theme';
import type { Track } from '@/types';
import { cn } from '@/utils/cn';
import { formatDuration } from '@/utils/format';
import { Text } from '../ui/Text';
import { Artwork } from './Artwork';

interface TrackRowProps {
  track: Track;
  onPress: (track: Track) => void;
  onMore?: (track: Track) => void;
  /** Show the artist and album under the title (default) or just artist. */
  showAlbum?: boolean;
}

function TrackRowBase({ track, onPress, onMore, showAlbum = false }: TrackRowProps) {
  const colors = useColors();
  const isCurrent = usePlaybackStore((s) => selectCurrentTrack(s)?.id === track.id);
  const playable = isPlayable(track);
  const subtitle = showAlbum && track.album ? `${track.artist} · ${track.album}` : track.artist;

  return (
    <Pressable
      onPress={() => onPress(track)}
      accessibilityRole="button"
      accessibilityLabel={`${track.title} by ${track.artist}${track.downloadStatus === 'downloaded' ? ', downloaded' : track.source === 'online' ? ', streams online' : ', not downloaded'}`}
      accessibilityState={{ selected: isCurrent }}
      className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
    >
      <View className={cn(!playable && 'opacity-60')}>
        <Artwork uri={track.artworkUri} seed={track.album ?? track.title} size={48} radius={8} />
      </View>
      <View className="flex-1">
        <Text
          variant="body"
          weight="medium"
          numberOfLines={1}
          className={cn(isCurrent && 'text-accent-soft', !playable && 'text-muted')}
        >
          {track.title}
        </Text>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          {track.downloadStatus === 'downloaded' ? (
            <Download size={12} color={colors.accentSoft} strokeWidth={2.25} />
          ) : track.source === 'online' ? (
            <Cloud size={12} color={colors.faint} strokeWidth={2} />
          ) : (
            <CloudOff size={12} color={colors.faint} strokeWidth={2} />
          )}
          <Text variant="label" numberOfLines={1} className="shrink">
            {subtitle}
          </Text>
        </View>
      </View>
      {track.isFavorite ? <Heart size={14} color={colors.accent} fill={colors.accent} /> : null}
      <Text variant="caption" className="w-10 text-right tabular-nums">
        {formatDuration(track.duration)}
      </Text>
      {onMore ? (
        <Pressable
          onPress={() => onMore(track)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`More options for ${track.title}`}
          className="h-11 w-8 items-center justify-center active:opacity-60"
        >
          <MoreHorizontal size={20} color={colors.muted} />
        </Pressable>
      ) : null}
    </Pressable>
  );
}

export const TrackRow = memo(TrackRowBase);
