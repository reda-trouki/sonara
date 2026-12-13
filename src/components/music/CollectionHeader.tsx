import { Play, Shuffle } from 'lucide-react-native';
import { View } from 'react-native';
import { Button } from '../ui/Button';
import { Text } from '../ui/Text';
import { Artwork } from './Artwork';

interface CollectionHeaderProps {
  title: string;
  subtitle: string;
  meta?: string;
  artworkUri: string | null;
  seed: string;
  round?: boolean;
  onPlay: () => void;
  onShuffle: () => void;
}

/** Hero used by playlist, album and artist screens: large art, titles, Play / Shuffle. */
export function CollectionHeader({
  title,
  subtitle,
  meta,
  artworkUri,
  seed,
  round = false,
  onPlay,
  onShuffle,
}: CollectionHeaderProps) {
  return (
    <View className="items-center px-5 pb-4 pt-2">
      <Artwork uri={artworkUri} seed={seed} size={220} radius={round ? 110 : 12} />
      <Text variant="display" className="mt-5 text-center" numberOfLines={2} accessibilityRole="header">
        {title}
      </Text>
      <Text variant="body" className="mt-1 text-center text-muted" numberOfLines={2}>
        {subtitle}
      </Text>
      {meta ? (
        <Text variant="caption" className="mt-1 text-center">
          {meta}
        </Text>
      ) : null}
      <View className="mt-5 w-full flex-row gap-3">
        <Button label="Play" icon={Play} onPress={onPlay} className="flex-1" />
        <Button label="Shuffle" icon={Shuffle} variant="secondary" onPress={onShuffle} className="flex-1" />
      </View>
    </View>
  );
}
