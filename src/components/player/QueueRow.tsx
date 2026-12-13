import { GripVertical, X } from 'lucide-react-native';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  type SharedValue,
  useAnimatedStyle,
  withSpring,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Pressable } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { IconButton } from '@/components/ui/IconButton';
import { Text } from '@/components/ui/Text';
import { useColors } from '@/theme';
import type { Track } from '@/types';
import { cn } from '@/utils/cn';
import { tick, press } from '@/utils/haptics';

export const QUEUE_ROW_HEIGHT = 64;

interface QueueRowProps {
  track: Track;
  index: number;
  count: number;
  isCurrent: boolean;
  /** Index being dragged, or -1. Shared so every row can shift without re-rendering. */
  activeIndex: SharedValue<number>;
  targetIndex: SharedValue<number>;
  dragY: SharedValue<number>;
  onPlay: (index: number) => void;
  onRemove: (index: number) => void;
  onMove: (from: number, to: number) => void;
}

export function QueueRow({
  track,
  index,
  count,
  isCurrent,
  activeIndex,
  targetIndex,
  dragY,
  onPlay,
  onRemove,
  onMove,
}: QueueRowProps) {
  const colors = useColors();

  const drag = usePanGesture({
    activateAfterLongPress: 0,
    minDistance: 2,
    onActivate: () => {
      'worklet';
      activeIndex.value = index;
      targetIndex.value = index;
      dragY.value = 0;
      scheduleOnRN(press);
    },
    onUpdate: (e) => {
      'worklet';
      dragY.value = e.translationY;
      const raw = Math.round(index + e.translationY / QUEUE_ROW_HEIGHT);
      const clamped = Math.min(count - 1, Math.max(0, raw));
      if (clamped !== targetIndex.value) {
        targetIndex.value = clamped;
        scheduleOnRN(tick);
      }
    },
    onFinalize: () => {
      'worklet';
      if (activeIndex.value !== index) return;
      const from = index;
      const to = targetIndex.value;
      activeIndex.value = -1;
      dragY.value = withSpring(0, { stiffness: 400, damping: 34 });
      if (to !== from) scheduleOnRN(onMove, from, to);
    },
  });

  const style = useAnimatedStyle(() => {
    const active = activeIndex.value;
    if (active === -1) return { transform: [{ translateY: withSpring(0, { stiffness: 400, damping: 34 }) }], zIndex: 0 };
    if (active === index) {
      return { transform: [{ translateY: dragY.value }, { scale: 1.02 }], zIndex: 10 };
    }
    const target = targetIndex.value;
    let shift = 0;
    if (active < index && index <= target) shift = -QUEUE_ROW_HEIGHT;
    else if (target <= index && index < active) shift = QUEUE_ROW_HEIGHT;
    return { transform: [{ translateY: withSpring(shift, { stiffness: 400, damping: 34 }) }], zIndex: 0 };
  });

  return (
    <Animated.View style={[{ height: QUEUE_ROW_HEIGHT }, style]} className="bg-elevated">
      <View className="h-full flex-row items-center gap-2 pl-5 pr-2">
        <Pressable
          onPress={() => onPlay(index)}
          accessibilityRole="button"
          accessibilityLabel={`Play ${track.title} by ${track.artist}`}
          className="flex-1 flex-row items-center gap-3 active:opacity-70"
        >
          <Artwork uri={track.artworkUri} seed={track.album ?? track.title} size={44} radius={8} />
          <View className="flex-1">
            <Text
              variant="body"
              weight="medium"
              numberOfLines={1}
              className={cn(isCurrent && 'text-accent-soft')}
            >
              {track.title}
            </Text>
            <Text variant="label" numberOfLines={1}>
              {track.artist}
            </Text>
          </View>
        </Pressable>
        <IconButton icon={X} label={`Remove ${track.title} from queue`} size={18} tone="muted" onPress={() => onRemove(index)} />
        <GestureDetector gesture={drag}>
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Reorder ${track.title}`}
            className="h-11 w-9 items-center justify-center"
          >
            <GripVertical size={20} color={colors.faint} />
          </View>
        </GestureDetector>
      </View>
    </Animated.View>
  );
}
