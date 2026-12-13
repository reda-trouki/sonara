import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Download, Home, Library, Search, type LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassView } from '@/components/glass/GlassView';
import { Text } from '@/components/ui/Text';
import { layout, useColors } from '@/theme';
import { tap } from '@/utils/haptics';
import { floatingShadow } from './floatingShadow';
import { MiniPlayer } from './MiniPlayer';

type TabBarRenderer = NonNullable<ComponentProps<typeof Tabs>['tabBar']>;
type BottomTabBarProps = Parameters<TabBarRenderer>[0];

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  index: { icon: Home, label: 'Home' },
  library: { icon: Library, label: 'Library' },
  downloads: { icon: Download, label: 'Downloads' },
  search: { icon: Search, label: 'Search' },
};

const PILL_PADDING = 6;
const SPRING = { stiffness: 520, damping: 40, mass: 0.9 } as const;

/**
 * Floating tab bar in the iOS style on both platforms: a rounded pill with the
 * main tabs, and Search as its own round button on the right. The mini player
 * floats just above it.
 */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const [innerWidth, setInnerWidth] = useState(0);

  const pillRoutes = state.routes.filter((r) => r.name !== 'search');
  const searchRoute = state.routes.find((r) => r.name === 'search');
  const activeName = state.routes[state.index]?.name;
  const pillIndex = pillRoutes.findIndex((r) => r.name === activeName);
  const slot = innerWidth / Math.max(1, pillRoutes.length);

  const x = useSharedValue(0);
  const visible = useSharedValue(0);
  const ready = useSharedValue(0);

  useEffect(() => {
    if (slot <= 0) return;
    visible.value = withSpring(pillIndex >= 0 ? 1 : 0, SPRING);
    if (pillIndex < 0) return;
    if (ready.value === 0) {
      x.value = pillIndex * slot; // first layout: jump, don't slide in from zero
      ready.value = 1;
    } else {
      x.value = withSpring(pillIndex * slot, SPRING);
    }
  }, [pillIndex, slot, x, visible, ready]);

  const highlight = useAnimatedStyle(() => ({
    opacity: visible.value,
    transform: [{ translateX: x.value }, { scale: 0.92 + visible.value * 0.08 }],
  }));

  const press = (route: (typeof state.routes)[number], focused: boolean) => {
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      tap();
      navigateToTab(route.key);
    }
  };

  const searchFocused = activeName === 'search';

  return (
    <View
      pointerEvents="box-none"
      className="absolute inset-x-0 bottom-0 px-4"
      style={{ paddingBottom: insets.bottom + layout.tabBarGap }}
    >
      <View pointerEvents="box-none" className="mb-2">
        <MiniPlayer />
      </View>

      <View className="flex-row items-center gap-2.5">
        <View className="flex-1" style={[{ height: layout.tabBarHeight, borderRadius: 9999 }, floatingShadow]}>
          <GlassView radius={9999} tone="strong" intensity={60} style={{ flex: 1, padding: PILL_PADDING }}>
            <View className="flex-1" onLayout={(e) => setInnerWidth(e.nativeEvent.layout.width)}>
              <Animated.View
                pointerEvents="none"
                className="absolute inset-y-0 overflow-hidden rounded-full"
                style={[{ width: slot, backgroundColor: `${colors.accent}33` }, highlight]}
              />
              <View className="flex-1 flex-row">
                {pillRoutes.map((route) => {
                  const meta = ICONS[route.name];
                  if (!meta) return null;
                  const focused = activeName === route.name;
                  const Icon = meta.icon;
                  const color = focused ? colors.foreground : colors.muted;
                  return (
                    <Pressable
                      key={route.key}
                      accessibilityRole="tab"
                      accessibilityLabel={meta.label}
                      accessibilityState={{ selected: focused }}
                      onPress={() => press(route, focused)}
                      className="flex-1 items-center justify-center gap-0.5"
                    >
                      <Icon size={22} color={color} strokeWidth={focused ? 2.25 : 1.75} />
                      <Text variant="caption" weight="semibold" style={{ color, fontSize: 10, lineHeight: 12 }}>
                        {meta.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </GlassView>
        </View>

        {searchRoute ? (
          <Pressable
            accessibilityRole="tab"
            accessibilityLabel="Search"
            accessibilityState={{ selected: searchFocused }}
            onPress={() => press(searchRoute, searchFocused)}
            className="active:opacity-80"
            style={[{ width: layout.tabBarHeight, height: layout.tabBarHeight, borderRadius: 9999 }, floatingShadow]}
          >
            <GlassView radius={9999} tone="strong" intensity={60} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: searchFocused ? colors.accent : undefined }}>
              <Search size={24} color={searchFocused ? colors.accentInk : colors.muted} strokeWidth={searchFocused ? 2.25 : 1.9} />
            </GlassView>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
