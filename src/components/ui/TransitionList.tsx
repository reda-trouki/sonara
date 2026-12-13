import type { ReactElement } from 'react';
import type { FlatListProps } from 'react-native';
import Transition from 'react-native-screen-transitions';

/**
 * Transition.FlatList coordinates list scrolling with sheet/dismiss gestures
 * but is typed with `unknown` items. This restores generics in one place.
 */
export const TransitionFlatList = Transition.FlatList as unknown as <T>(
  props: FlatListProps<T>,
) => ReactElement;
