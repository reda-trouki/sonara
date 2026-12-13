import { memo } from 'react';
import { Pressable, View } from 'react-native';
import { useColors } from '@/theme';
import { Text } from '../ui/Text';
import { Artwork } from './Artwork';

interface MediaCardProps {
  title: string;
  subtitle?: string;
  artworkUri: string | null | undefined;
  seed: string;
  size?: number;
  /** Circle crop for artists. */
  round?: boolean;
  onPress: () => void;
}

function MediaCardBase({ title, subtitle, artworkUri, seed, size = 148, round = false, onPress }: MediaCardProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      style={{ width: size }}
      className="active:opacity-70"
    >
      <View
        style={{
          width: size,
          height: size,
          borderRadius: round ? size / 2 : 14,
          borderWidth: 1,
          borderColor: colors.glassBorder,
          overflow: 'hidden',
        }}
      >
        <Artwork uri={artworkUri} seed={seed} size={size - 2} radius={round ? size / 2 : 13} />
      </View>
      <View className="mt-2.5">
        <Text variant="body" weight="medium" numberOfLines={1} className={round ? 'text-center' : undefined}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="label" numberOfLines={1} className={round ? 'text-center' : undefined}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export const MediaCard = memo(MediaCardBase);
