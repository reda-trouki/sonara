import { Image } from 'expo-image';
import { Music2 } from 'lucide-react-native';
import { memo } from 'react';
import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { useColors } from '@/theme';
import { hashHue } from '@/utils/format';
import { VinylArt, vinylSeedFromUri } from './VinylArt';

interface ArtworkProps {
  uri: string | null | undefined;
  /** Seed for the generated fallback so the same item always looks the same. */
  seed: string;
  size: number;
  radius?: number;
}

/**
 * Cover image with a deterministic generated fallback (tonal violet-ish tile),
 * used when a track has no artwork, e.g. local files without embedded art.
 */
function ArtworkBase({ uri, seed, size, radius = 8 }: ArtworkProps) {
  const colors = useColors();
  const hue = 250 + (hashHue(seed) % 60) - 30; // stay in the brand's violet range
  const a = `hsl(${hue}, 38%, 24%)`;
  const b = `hsl(${hue + 20}, 32%, 14%)`;
  const vinylSeed = vinylSeedFromUri(uri);

  return (
    <View style={{ width: size, height: size, borderRadius: radius, overflow: 'hidden' }}>
      {vinylSeed ? (
        <VinylArt seed={vinylSeed} size={size} />
      ) : uri ? (
        <Image
          source={{ uri }}
          style={{ width: size, height: size }}
          contentFit="cover"
          transition={150}
          cachePolicy="disk"
          recyclingKey={uri}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <>
          <Svg width={size} height={size}>
            <Defs>
              <LinearGradient id="g" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={a} />
                <Stop offset="1" stopColor={b} />
              </LinearGradient>
            </Defs>
            <Rect width={size} height={size} fill="url(#g)" />
          </Svg>
          <View className="absolute inset-0 items-center justify-center">
            <Music2 size={Math.max(16, size * 0.32)} color={colors.accentSoft} strokeWidth={1.5} />
          </View>
        </>
      )}
    </View>
  );
}

export const Artwork = memo(ArtworkBase);
