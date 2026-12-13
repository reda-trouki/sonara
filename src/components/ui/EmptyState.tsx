import type { LucideIcon } from 'lucide-react-native';
import { View } from 'react-native';
import { GlassView } from '@/components/glass/GlassView';
import { useColors } from '@/theme';
import { Button } from './Button';
import { Text } from './Text';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  /** One sentence on what to do next. */
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  tone?: 'neutral' | 'error';
}

/** Used for empty lists, no-results and error states alike. Always offers a way forward. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  tone = 'neutral',
}: EmptyStateProps) {
  const colors = useColors();
  return (
    <View className="items-center px-10 py-16" accessibilityRole="summary">
      <GlassView blur={false} radius={18} style={{ marginBottom: 20, height: 64, width: 64, alignItems: 'center', justifyContent: 'center' }}>
        <Icon size={26} color={tone === 'error' ? colors.danger : colors.accentSoft} strokeWidth={1.5} />
      </GlassView>
      <Text variant="heading" className="text-center">
        {title}
      </Text>
      <Text variant="body" className="mt-1.5 text-center text-muted">
        {description}
      </Text>
      {actionLabel && onAction ? (
        <Button label={actionLabel} variant="secondary" onPress={onAction} className="mt-6" />
      ) : null}
    </View>
  );
}
