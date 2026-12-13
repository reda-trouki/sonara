import { router } from 'expo-router';
import { ChevronLeft } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { IconButton } from './IconButton';
import { Text } from './Text';

interface ScreenHeaderProps {
  title?: string;
  right?: ReactNode;
  /** Hide the back button on root-level screens. */
  noBack?: boolean;
}

export function ScreenHeader({ title, right, noBack = false }: ScreenHeaderProps) {
  return (
    <View className="h-14 flex-row items-center px-2">
      <View className="w-11">
        {noBack ? null : <IconButton icon={ChevronLeft} label="Go back" onPress={() => router.back()} />}
      </View>
      <View className="flex-1 items-center">
        {title ? (
          <Text variant="heading" numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        ) : null}
      </View>
      <View className="min-w-11 items-end">{right}</View>
    </View>
  );
}
