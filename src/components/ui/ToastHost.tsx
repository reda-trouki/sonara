import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassView } from '@/components/glass/GlassView';
import { useUiStore } from '@/stores/uiStore';
import { useColors } from '@/theme';
import { layout } from '@/theme';
import { Text } from './Text';

/** Mount once at the root. Sits above the mini player and tab bar. */
export function ToastHost() {
  const toast = useUiStore((s) => s.toast);
  const insets = useSafeAreaInsets();
  const colors = useColors();

  if (!toast) return null;
  const Icon = toast.kind === 'success' ? CheckCircle2 : toast.kind === 'error' ? AlertCircle : Info;
  const tint =
    toast.kind === 'success' ? colors.success : toast.kind === 'error' ? colors.danger : colors.accentSoft;

  return (
    <View
      pointerEvents="none"
      className="absolute inset-x-0 items-center px-5"
      style={{ bottom: insets.bottom + layout.tabBarGap + layout.tabBarHeight + layout.miniPlayerHeight + 20 }}
    >
      <Animated.View
        key={toast.id}
        entering={FadeInDown.duration(180)}
        exiting={FadeOutDown.duration(160)}
        accessibilityLiveRegion="polite"
        style={{ maxWidth: '100%' }}
      >
        <GlassView radius={16} tone="strong" intensity={70} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 12 }}>
          <Icon size={18} color={tint} strokeWidth={2} />
          <Text variant="body" weight="medium" className="shrink">
            {toast.message}
          </Text>
        </GlassView>
      </Animated.View>
    </View>
  );
}
