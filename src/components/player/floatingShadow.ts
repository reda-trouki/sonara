import type { ViewStyle } from 'react-native';

/**
 * Soft drop shadow for floating chrome (tab bar, mini player), iOS only.
 * Deliberately no Android `elevation`: it lifts the view above later screens
 * (player, sheets) in the z-order, so the tab bar would draw over them.
 * On Android the border carries the separation.
 */
export const floatingShadow: ViewStyle = {
  shadowColor: '#000000',
  shadowOpacity: 0.28,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
};
