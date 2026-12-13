import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, type PressableProps } from 'react-native';
import { useColors } from '@/theme';
import { cn } from '@/utils/cn';
import { tap } from '@/utils/haptics';
import { Text } from './Text';

interface ButtonProps extends Omit<PressableProps, 'children'> {
  /** Verb-first: "Import playlist", not "Submit". */
  label: string;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  className?: string;
}


export function Button({
  label,
  icon: Icon,
  variant = 'primary',
  loading = false,
  disabled,
  className,
  onPress,
  ...rest
}: ButtonProps) {
  const colors = useColors();
  const textColor =
    variant === 'primary' ? colors.accentInk : variant === 'danger' ? colors.danger : colors.foreground;
  const inactive = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!inactive, busy: loading }}
      disabled={inactive}
      onPress={(e) => {
        tap();
        onPress?.(e);
      }}
      className={cn(
        'h-12 flex-row items-center justify-center gap-2 overflow-hidden rounded-md px-5 active:opacity-80',
        inactive && 'opacity-50',
        className,
      )}
      style={[
        variant === 'secondary' || variant === 'danger'
          ? { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }
          : null,
        variant === 'primary' ? { backgroundColor: colors.accent } : null,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : Icon ? (
        <Icon size={18} color={textColor} strokeWidth={2} />
      ) : null}
      <Text variant="body" weight="semibold" style={{ color: textColor }}>
        {label}
      </Text>
    </Pressable>
  );
}
