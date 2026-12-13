import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';
import { create } from 'zustand';

export type BlurTargetRef = RefObject<ComponentRef<typeof View> | null>;

interface BlurTargetState {
  /** The most recently focused screen's blur target (Android only). */
  target: BlurTargetRef | null;
  setTarget: (ref: BlurTargetRef) => void;
}

/**
 * Android can only blur a view that is wrapped in a BlurTargetView, and the blur
 * must sit outside that wrapper. Every Screen registers itself here when it gains
 * focus, so the floating tab bar, mini player and sheets (all outside any Screen)
 * can blur whichever screen is currently underneath them.
 */
export const useBlurTargetStore = create<BlurTargetState>((set) => ({
  target: null,
  setTarget: (ref) => set((s) => (s.target === ref ? s : { target: ref })),
}));
