import type { LucideIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { useColors } from '@/theme';
import { cn } from '@/utils/cn';
import { tap } from '@/utils/haptics';
import { Text } from './Text';

interface ActionRowProps {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  destructive?: boolean;
  disabled?: boolean;
  hint?: string;
}

/** 52px menu row used in sheets. */
export function ActionRow({ icon: Icon, label, onPress, destructive, disabled, hint }: ActionRowProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled }}
      className={cn('h-[52px] flex-row items-center gap-4 px-5 active:bg-surface', disabled && 'opacity-40')}
    >
      <Icon size={20} color={destructive ? colors.danger : colors.foreground} strokeWidth={1.75} />
      <Text variant="body" weight="medium" style={destructive ? { color: colors.danger } : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}
