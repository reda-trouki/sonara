import { useEffect } from 'react';
import type { DimensionValue, StyleProp, ViewStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useColors } from '@/theme';

interface SkeletonProps {
  width?: DimensionValue;
  height?: DimensionValue;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}

/** Quiet opacity pulse; static when the user prefers reduced motion. */
export function Skeleton({ width = '100%', height = 16, radius = 8, style }: SkeletonProps) {
  const colors = useColors();
  const reduced = useReducedMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduced) return;
    pulse.value = withRepeat(withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [pulse, reduced]);

  const animated = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[{ width, height, borderRadius: radius, backgroundColor: colors.elevated }, animated, style]}
    />
  );
}

/** Placeholder matching TrackRow's footprint. */
export function TrackRowSkeleton() {
  return (
    <Animated.View className="h-16 flex-row items-center gap-3 px-5">
      <Skeleton width={48} height={48} radius={8} />
      <Animated.View className="flex-1 gap-2">
        <Skeleton width="60%" height={14} />
        <Skeleton width="38%" height={12} />
      </Animated.View>
    </Animated.View>
  );
}

export function TrackListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <Animated.View>
      {Array.from({ length: rows }, (_, i) => (
        <TrackRowSkeleton key={i} />
      ))}
    </Animated.View>
  );
}
