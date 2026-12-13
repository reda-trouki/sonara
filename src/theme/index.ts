import { useUniwind } from 'uniwind';

/**
 * JS mirror of the CSS variables in global.css. Needed where a className
 * cannot be used (SVG strokes, native tab bar tint, Reanimated styles).
 * Keep in sync with global.css.
 */
export const palette = {
  dark: {
    background: '#0A0A0A',
    surface: '#141414',
    elevated: '#1C1C1C',
    border: '#262626',
    foreground: '#FAFAFA',
    muted: '#A3A3A3',
    faint: '#6E6E6E',
    accent: '#6D5AE6',
    accentSoft: '#A99DFF',
    accentInk: '#FFFFFF',
    danger: '#F87171',
    success: '#4ADE80',
    glassFill: 'rgba(255,255,255,0.05)',
    glassStrong: 'rgba(20,20,20,0.62)',
    glassFallback: 'rgba(22,22,22,0.94)',
    glassBorder: 'rgba(255,255,255,0.09)',
    glassHighlight: 'rgba(255,255,255,0.14)',
  },
  light: {
    background: '#FFFFFF',
    surface: '#F5F5F5',
    elevated: '#FFFFFF',
    border: '#E5E5E5',
    foreground: '#09090B',
    muted: '#52525B',
    faint: '#8A8A8A',
    accent: '#5B46D6',
    accentSoft: '#5B46D6',
    accentInk: '#FFFFFF',
    danger: '#DC2626',
    success: '#16A34A',
    glassFill: 'rgba(255,255,255,0.7)',
    glassStrong: 'rgba(255,255,255,0.68)',
    glassFallback: 'rgba(255,255,255,0.95)',
    glassBorder: 'rgba(10,10,20,0.08)',
    glassHighlight: 'rgba(255,255,255,0.95)',
  },
} as const;

export type ThemeColors = { [K in keyof (typeof palette)['dark']]: string };

export const radius = { sm: 8, md: 12, lg: 20 } as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const layout = {
  /** Horizontal screen gutter. */
  gutter: 20,
  tabBarHeight: 64,
  /** Gap between the floating tab bar and the bottom safe-area edge. */
  tabBarGap: 8,
  miniPlayerHeight: 64,
  minTouch: 44,
} as const;

export function useColors(): ThemeColors {
  const { theme } = useUniwind();
  return theme === 'light' ? palette.light : palette.dark;
}

/** Flat card: solid surface with a hairline edge. Glass is reserved for floating chrome. */
export function glassStyle(c: ThemeColors) {
  return { backgroundColor: c.surface, borderWidth: 1, borderColor: c.border } as const;
}
