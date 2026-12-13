import { Pressable, View } from 'react-native';
import { Text } from './Text';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SectionHeader({ title, actionLabel, onAction }: SectionHeaderProps) {
  return (
    <View className="flex-row items-end justify-between px-5 pb-3 pt-7">
      <Text variant="title" accessibilityRole="header">
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${title}`}
          className="min-h-11 justify-center active:opacity-60"
        >
          <Text variant="label" weight="semibold" className="text-accent-soft">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
