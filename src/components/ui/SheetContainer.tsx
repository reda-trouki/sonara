import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassView } from '@/components/glass/GlassView';
import { useColors } from '@/theme';
import { Text } from './Text';

interface SheetContainerProps {
  title?: string;
  children: ReactNode;
  /**
   * 'fit' (default): sizes to its content, for sheets using snapPoints ['auto'].
   * 'fill': fills the sheet layer, for fractional snap points such as [0.65, 1].
   * 'top': drops in from the top edge (use with the topModal transition).
   */
  mode?: 'fit' | 'fill' | 'top';
  /** Fit sheets stop growing at this fraction of the screen; content then scrolls. */
  maxHeightFraction?: number;
  right?: ReactNode;
}

/** Bottom padding lists inside a sheet need so the last row clears the gesture area. */
export function useSheetBottomInset(): number {
  return useSafeAreaInsets().bottom + 16;
}

/** Shared chrome for every sheet: grabber, optional title, rounded edge. */
export function SheetContainer({ title, children, mode = 'fit', maxHeightFraction = 0.75, right }: SheetContainerProps) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const colors = useColors();

  const header = title ? (
    <View className="flex-row items-center justify-between px-5 pb-2 pt-2">
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {right}
    </View>
  ) : null;
  const grabber = (
    <View className="items-center pb-1 pt-2.5">
      <View className="h-1 w-10 rounded-full" style={{ backgroundColor: colors.glassBorder }} />
    </View>
  );

  if (mode === 'top') {
    return (
      <GlassView radius={20} bottomOnly tone="strong" intensity={80} style={{ paddingTop: insets.top + 8 }}>
        {header}
        <View style={{ maxHeight: height * 0.7 }}>{children}</View>
        <View className="items-center pb-2.5 pt-3">
          <View className="h-1 w-10 rounded-full" style={{ backgroundColor: colors.glassBorder }} />
        </View>
      </GlassView>
    );
  }

  if (mode === 'fill') {
    return (
      <GlassView radius={24} topOnly tone="strong" intensity={80} style={{ flex: 1 }}>
        {grabber}
        {header}
        <View className="flex-1">{children}</View>
      </GlassView>
    );
  }

  return (
    <GlassView
      radius={24}
      topOnly
      tone="strong"
      intensity={80}
      style={{ maxHeight: height * maxHeightFraction, paddingBottom: insets.bottom + 12 }}
    >
      {grabber}
      {header}
      <View style={{ flexShrink: 1 }}>{children}</View>
    </GlassView>
  );
}
