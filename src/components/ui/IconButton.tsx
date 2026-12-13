import type { LucideIcon } from 'lucide-react-native';
import { Pressable, type PressableProps } from 'react-native';
import { useColors } from '@/theme';
import { cn } from '@/utils/cn';
import { tap } from '@/utils/haptics';

interface IconButtonProps extends Omit<PressableProps, 'children'> {
  icon: LucideIcon;
  /** Required: icon-only controls must be announced by screen readers. */
  label: string;
  size?: number;
  tone?: 'default' | 'muted' | 'accent' | 'danger';
  /** Filled surface behind the icon. */
  filled?: boolean;
  /** Skip the built-in light haptic (e.g. when the handler fires its own). */
  silent?: boolean;
  strokeWidth?: number;
  className?: string;
}

/** 44×44 minimum touch target regardless of icon size. */
export function IconButton({
  icon: Icon,
  label,
  size = 22,
  tone = 'default',
  filled = false,
  silent = false,
  strokeWidth = 1.75,
  className,
  onPress,
  disabled,
  ...rest
}: IconButtonProps) {
  const colors = useColors();
  const color =
    tone === 'accent'
      ? colors.accent
      : tone === 'muted'
        ? colors.muted
        : tone === 'danger'
          ? colors.danger
          : colors.foreground;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={6}
      style={filled ? { backgroundColor: colors.glassFill, borderWidth: 1, borderColor: colors.glassBorder } : undefined}
      disabled={disabled}
      onPress={(e) => {
        if (!silent) tap();
        onPress?.(e);
      }}
      className={cn(
        'h-11 w-11 items-center justify-center rounded-full active:opacity-60',
        disabled && 'opacity-40',
        className,
      )}
      {...rest}
    >
      <Icon size={size} color={color} strokeWidth={strokeWidth} />
    </Pressable>
  );
}
