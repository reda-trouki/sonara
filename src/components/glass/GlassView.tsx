import { BlurView } from 'expo-blur';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useUniwind } from 'uniwind';
import { useBlurTargetStore } from '@/stores/blurTargetStore';
import { useColors } from '@/theme';

interface GlassViewProps extends Omit<ViewProps, 'style' | 'children'> {
  children?: ReactNode;
  /** Corner radius. Use 9999 for a pill. */
  radius?: number;
  /** 'regular' for cards, 'strong' for chrome that floats over content (bars, sheets). */
  tone?: 'regular' | 'strong';
  /** Live blur of what is behind. Turn off for cards inside scrolling lists. */
  blur?: boolean;
  /** Blur strength, 1-100. */
  intensity?: number;
  /** Only round the top corners (bottom sheets). */
  topOnly?: boolean;
  /** Only round the bottom corners (top sheets). */
  bottomOnly?: boolean;
  style?: StyleProp<ViewStyle>;
  className?: string;
}

/**
 * Frosted glass: a real blur of what is behind it, a thin tint, a 1px edge and a
 * soft top-left sheen. Where a real blur is not available (Android without a
 * target, or the blur turned off) it falls back to a denser tint so text stays
 * readable.
 */
export function GlassView({
  children,
  radius = 20,
  tone = 'regular',
  blur = true,
  intensity = 45,
  topOnly,
  bottomOnly,
  style,
  className,
  ...rest
}: GlassViewProps) {
  const colors = useColors();
  const { theme } = useUniwind();
  const target = useBlurTargetStore((s) => s.target);

  const android = Platform.OS === 'android';
  const blurred = blur && (!android || target !== null);
  const tint = tone === 'strong' ? colors.glassStrong : colors.glassFill;
  // Chrome that wanted a blur but cannot have one gets the denser tint; plain cards keep the light one.
  const fill = blur && !blurred ? colors.glassFallback : tint;

  const corners: ViewStyle = topOnly
    ? { borderTopLeftRadius: radius, borderTopRightRadius: radius }
    : bottomOnly
      ? { borderBottomLeftRadius: radius, borderBottomRightRadius: radius }
      : { borderRadius: radius };

  return (
    <View
      {...rest}
      className={className}
      style={[
        corners,
        {
          overflow: 'hidden',
          borderWidth: StyleSheet.hairlineWidth * 2,
          borderColor: colors.glassBorder,
        },
        style,
      ]}
    >
      {blurred ? (
        <BlurView
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          intensity={intensity}
          tint={theme === 'light' ? 'light' : 'dark'}
          blurTarget={android ? (target ?? undefined) : undefined}
          blurMethod={android ? 'dimezisBlurViewSdk31Plus' : undefined}
        />
      ) : null}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: fill }]} />
      {/* 1px light catch on the top edge, like a bevelled pane */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', top: 0, left: 14, right: 14, height: 1, backgroundColor: colors.glassHighlight }}
      />
      {children}
    </View>
  );
}
