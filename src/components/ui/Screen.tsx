import { useFocusEffect } from 'expo-router';
import { BlurTargetView } from 'expo-blur';
import { type ComponentRef, type ReactNode, useCallback, useRef } from 'react';
import { Platform, View, type ViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBlurTargetStore } from '@/stores/blurTargetStore';
import { useColors } from '@/theme';
import { cn } from '@/utils/cn';

interface ScreenProps extends ViewProps {
  children: ReactNode;
  /** Apply the top safe-area inset. Turn off when a header already does. */
  safeTop?: boolean;
  safeBottom?: boolean;
  className?: string;
}

/**
 * Opaque, themed screen root. Screens stay opaque so transitions read cleanly;
 * the glass chrome (tab bar, mini player, sheets) blurs the content under it.
 */
export function Screen({
  children,
  safeTop = true,
  safeBottom = false,
  className,
  style,
  ...rest
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  const targetRef = useRef<ComponentRef<typeof View>>(null);
  const setTarget = useBlurTargetStore((s) => s.setTarget);

  useFocusEffect(
    useCallback(() => {
      if (Platform.OS === 'android') setTarget(targetRef);
    }, [setTarget]),
  );

  const colors = useColors();

  const content = (
    <View
      className={cn('flex-1', className)}
      style={[{ paddingTop: safeTop ? insets.top : 0, paddingBottom: safeBottom ? insets.bottom : 0 }, style]}
      {...rest}
    >
      {children}
    </View>
  );

  // BlurTargetView is a native view that Uniwind does not style, so it gets explicit
  // flex/background styles instead of classNames (a className here collapsed it to 0px).
  if (Platform.OS === 'android') {
    return (
      <BlurTargetView ref={targetRef} style={{ flex: 1, backgroundColor: colors.background }}>
        {content}
      </BlurTargetView>
    );
  }
  return <View className="flex-1 bg-background">{content}</View>;
}
