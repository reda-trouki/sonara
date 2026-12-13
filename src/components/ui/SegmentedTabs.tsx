import { useCallback, useState } from 'react';
import { type LayoutChangeEvent, Pressable, ScrollView, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { glassStyle, useColors } from '@/theme';
import { tap } from '@/utils/haptics';
import { Text } from './Text';

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
}

interface SegmentedTabsProps<K extends string> {
  options: readonly SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
}

const SPRING = { stiffness: 520, damping: 42, mass: 0.9 } as const;

/** Filter tabs with a single pill that slides between options. */
export function SegmentedTabs<K extends string>({ options, value, onChange }: SegmentedTabsProps<K>) {
  const colors = useColors();
  const [layouts, setLayouts] = useState<Record<string, { x: number; width: number }>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);
  const ready = useSharedValue(0);

  const move = useCallback(
    (key: string, all: Record<string, { x: number; width: number }>) => {
      const l = all[key];
      if (!l) return;
      if (ready.value === 0) {
        // First measurement: jump, don't animate in from zero.
        x.value = l.x;
        width.value = l.width;
        ready.value = 1;
      } else {
        x.value = withSpring(l.x, SPRING);
        width.value = withSpring(l.width, SPRING);
      }
    },
    [ready, width, x],
  );

  const onItemLayout = (key: string) => (e: LayoutChangeEvent) => {
    const { x: lx, width: lw } = e.nativeEvent.layout;
    setLayouts((prev) => {
      const next = { ...prev, [key]: { x: lx, width: lw } };
      if (key === value) move(key, next);
      return next;
    });
  };

  const select = (key: K) => {
    if (key === value) return;
    tap();
    move(key, layouts);
    onChange(key);
  };

  const pill = useAnimatedStyle(() => ({
    opacity: ready.value,
    width: width.value,
    transform: [{ translateX: x.value }],
  }));

  return (
    <ScrollView
      horizontal
      // RN ScrollView grows to fill free space by default, which stretched the pill vertically.
      style={{ flexGrow: 0 }}
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="px-5"
      accessibilityRole="tablist"
    >
      <View
        className="flex-row rounded-full"
        style={glassStyle(colors)}
      >
        <Animated.View
          pointerEvents="none"
          className="absolute bottom-0 top-0 overflow-hidden rounded-full"
          style={[{ backgroundColor: colors.accent }, pill]}
        />
        {options.map((option) => {
          const selected = option.key === value;
          return (
            <Pressable
              key={option.key}
              onLayout={onItemLayout(option.key)}
              onPress={() => select(option.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              className="h-10 min-w-16 items-center justify-center rounded-full px-4"
            >
              <Text
                variant="label"
                weight="semibold"
                style={{ color: selected ? colors.accentInk : colors.muted }}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
