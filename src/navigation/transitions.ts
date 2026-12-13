import { Extrapolation, interpolate } from 'react-native-reanimated';
import Transition from 'react-native-screen-transitions';
import type { BlankStackNavigationOptions } from 'react-native-screen-transitions/expo-router';

/**
 * Screen transitions for Sonara, built on react-native-screen-transitions v4.
 * Interpolators return layer slots (`content`, `backdrop`). The presets follow
 * the project's reference set:
 *  - slideFromRight   detail screens (playlist / album / artist / settings / import)
 *  - fullScreenSheet  Now Playing: slides up, the screen underneath scales back
 *  - bottomSheet      queue, track actions, add to playlist (snap points)
 *  - topModal         create / rename playlist
 */

const SNAPPY_SPRING = { stiffness: 1000, damping: 500, mass: 3, overshootClamping: true };
// Snap-point moves are smaller than a full enter/exit, so use a softer spring.
const SHEET_SNAP_SPRING = { stiffness: 300, damping: 30 };
const SNAPPY_SPEC = { open: SNAPPY_SPRING, close: SNAPPY_SPRING };

// Screens that don't cover the whole screen need the screen underneath to stay
// painted instead of being hidden.
const KEEP_PREVIOUS_VISIBLE = { inactiveBehavior: 'pause' } as const;

export interface TransitionOptions {
  /**
   * Extra distance (dp) between the bottom of the window the library measures
   * and the real bottom of the screen. Android edge-to-edge can report a window
   * shorter than the root view; sheets add this so they still reach the bottom.
   */
  bottomGap?: number;
}

export function createTransitions({ bottomGap = 0 }: TransitionOptions = {}) {
  /** Horizontal push with a light parallax and dim on the screen underneath. */
  const slideFromRight: BlankStackNavigationOptions = {
    gestureEnabled: true,
    gestureDirection: 'horizontal',
    screenStyleInterpolator: ({ progress, layouts: { screen } }) => {
      'worklet';
      const translateX = interpolate(
        progress,
        [0, 1, 2],
        [screen.width, 0, -screen.width * 0.25],
        Extrapolation.CLAMP,
      );
      const dim = interpolate(progress, [1, 2], [0, 0.35], Extrapolation.CLAMP);
      return {
        content: { style: { transform: [{ translateX }] } },
        backdrop: { style: { backgroundColor: '#000000', opacity: dim } },
      };
    },
    transitionSpec: {
      open: Transition.Specs.DefaultSpec,
      close: Transition.Specs.DefaultSpec,
    },
  };

  /** Full-screen sheet: slides up and scales the screen underneath back. */
  const fullScreenSheet: BlankStackNavigationOptions = {
    experimental_enableHighRefreshRate: true,
    ...KEEP_PREVIOUS_VISIBLE,
    gestureEnabled: true,
    gestureDirection: 'vertical',
    screenStyleInterpolator: ({ insets: { top }, layouts: { screen: { height } }, progress }) => {
      'worklet';
      const scale = interpolate(progress, [0, 1, 2], [1, 1, 0.96], 'clamp');
      const translateY = interpolate(progress, [0, 1, 2], [height + bottomGap, 0, top - 14], 'clamp');
      return {
        content: { style: { transform: [{ scale }, { translateY }] } },
        backdrop: { style: { backgroundColor: 'transparent' } },
      };
    },
    transitionSpec: SNAPPY_SPEC,
  };

  /**
   * Bottom sheet with snap points (fractions of the screen, or 'auto' to fit the
   * content). Use Transition.FlatList / ScrollView inside so scrolling and the
   * sheet gestures cooperate. The screen underneath scales back like a page sheet.
   */
  function bottomSheet({
    snapPoints = [0.5, 1],
    initialSnapIndex = 0,
    backdropOpacity = 0.4,
    backgroundScale = 0.92,
    backgroundRadius = 24,
  }: {
    snapPoints?: (number | 'auto')[];
    initialSnapIndex?: number;
    backdropOpacity?: number;
    /** Scale of the screen underneath when fully open. 1 turns the effect off. */
    backgroundScale?: number;
    backgroundRadius?: number;
  } = {}): BlankStackNavigationOptions {
    const numeric = snapPoints.filter((p): p is number => typeof p === 'number');
    // Dim fully once the first detent is reached ('auto' sheets are short, so dim early).
    const firstSnap = numeric.length > 0 ? Math.min(...numeric) : 0.3;

    return {
      ...KEEP_PREVIOUS_VISIBLE,
      gestureEnabled: true,
      gestureDirection: 'vertical',
      snapPoints,
      initialSnapIndex,
      backdropBehavior: 'dismiss',
      sheetScrollGestureBehavior: 'expand-and-collapse',
      // With snap points, `progress` is the sheet's height as a fraction of the screen.
      // This also runs for the screen underneath (focused === false), where
      // progress = 1 + the sheet's progress.
      screenStyleInterpolator: ({ progress, focused, layouts: { screen: { height } } }) => {
        'worklet';
        const dim = interpolate(progress, [0, firstSnap], [0, backdropOpacity], 'clamp');

        if (focused) {
          const translateY = interpolate(progress, [0, 1], [height, 0], 'clamp') + bottomGap;
          return {
            content: { style: { transform: [{ translateY }] } },
            backdrop: { style: { backgroundColor: 'black', opacity: dim } },
          };
        }

        const scale = interpolate(progress, [1, 2], [1, backgroundScale], 'clamp');
        const borderRadius = interpolate(progress, [1, 2], [0, backgroundRadius], 'clamp');
        return {
          content: {
            style: { transform: [{ scale }], borderRadius, borderCurve: 'continuous', overflow: 'hidden' },
          },
        };
      },
      transitionSpec: {
        open: SNAPPY_SPRING,
        close: SNAPPY_SPRING,
        expand: SHEET_SNAP_SPRING,
        collapse: SHEET_SNAP_SPRING,
      },
    };
  }

  /**
   * Modal that drops in from the top edge at its own content height (no snap
   * points, so there is nothing to size around). Swipe up or tap outside to close.
   */
  const topModal: BlankStackNavigationOptions = {
    ...KEEP_PREVIOUS_VISIBLE,
    gestureEnabled: true,
    gestureDirection: 'vertical-inverted',
    backdropBehavior: 'dismiss',
    screenStyleInterpolator: ({ progress, focused, layouts: { screen: { height } } }) => {
      'worklet';
      // Screen underneath: leave it alone.
      if (!focused) return {};
      const translateY = interpolate(progress, [0, 1], [-(height + bottomGap), 0], 'clamp');
      const dim = interpolate(progress, [0, 1], [0, 0.45], 'clamp');
      return {
        content: { style: { transform: [{ translateY }] } },
        backdrop: { style: { backgroundColor: 'black', opacity: dim } },
      };
    },
    transitionSpec: SNAPPY_SPEC,
  };

  return {
    slideFromRight,
    fullScreenSheet,
    topModal,
    /** Queue: opens at 65% and expands to full height. */
    queueSheet: bottomSheet({ snapPoints: [0.65, 1], backgroundScale: 0.94 }),
    /** Small action sheets: fit their content, no background scaling. */
    actionSheet: bottomSheet({ snapPoints: ['auto'], backgroundScale: 1, backgroundRadius: 0, backdropOpacity: 0.5 }),
  };
}
