import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { levels, pulse, relaxLevels } from '@/services/audio/audioLevels';
import { seek, startVisualizer, stopVisualizer } from '@/services/audio/playbackService';
import { usePlaybackStore, useProgressStore } from '@/stores/playbackStore';
import { useColors } from '@/theme';
import { formatDuration } from '@/utils/format';
import { tap, tick } from '@/utils/haptics';
import { Artwork } from '../music/Artwork';
import { Text } from '../ui/Text';

const AnimatedPath = Animated.createAnimatedComponent(Path);

const BAND = 30; // width of the ring band around the artwork
const WAVE_STROKE = 2.2;
const WAVE_AMP = 11; // max swing either side of the ring line; the band is 30px wide
const CHIP_W = 48;
const CHIP_H = 24;
/** Points around the waveform ring. Mirrored left/right, so 48 bands become 96 points. */
const POINTS = 96;

/**
 * Builds one half of the circular waveform: the part already played (from 12 o'clock
 * to the playhead) or the part still to come. Each point's radius is pushed in or out
 * by that band's level, alternating sides so it reads as a waveform trace.
 */
function wavePath(
  lv: readonly number[],
  progress: number,
  c: number,
  r: number,
  amp: number,
  played: boolean,
): string {
  'worklet';
  const n = POINTS;
  const head = Math.min(n, Math.max(0, progress * n));
  const whole = Math.floor(head);
  const frac = head - whole;

  const px = (k: number) => {
    'worklet';
    const kk = k % n;
    const band = kk < n / 2 ? kk : n - 1 - kk;
    const off = (0.1 + 0.9 * (lv[band] ?? 0)) * amp * (kk % 2 === 0 ? 1 : -1);
    return c + Math.sin((k / n) * 2 * Math.PI) * (r + off);
  };
  const py = (k: number) => {
    'worklet';
    const kk = k % n;
    const band = kk < n / 2 ? kk : n - 1 - kk;
    const off = (0.1 + 0.9 * (lv[band] ?? 0)) * amp * (kk % 2 === 0 ? 1 : -1);
    return c - Math.cos((k / n) * 2 * Math.PI) * (r + off);
  };

  // The playhead sits between points `whole` and `whole + 1`.
  const hx = px(whole) + (px(whole + 1) - px(whole)) * frac;
  const hy = py(whole) + (py(whole + 1) - py(whole)) * frac;

  let d = '';
  if (played) {
    d = `M${px(0).toFixed(1)} ${py(0).toFixed(1)}`;
    for (let k = 1; k <= whole; k++) d += `L${px(k).toFixed(1)} ${py(k).toFixed(1)}`;
    d += `L${hx.toFixed(1)} ${hy.toFixed(1)}`;
  } else {
    d = `M${hx.toFixed(1)} ${hy.toFixed(1)}`;
    for (let k = whole + 1; k <= n; k++) d += `L${px(k).toFixed(1)} ${py(k).toFixed(1)}`;
  }
  return d;
}


interface ArtworkRingProps {
  size: number;
  uri: string | null;
  seed: string;
}

/**
 * Round artwork inside a ring that doubles as the seek control: the arc shows
 * progress, a time chip rides its head, and dragging the ring scrubs. The
 * playhead only moves once, on release, so scrubbing never stutters audio.
 */
export function ArtworkRing({ size, uri, seed }: ArtworkRingProps) {
  const colors = useColors();
  const position = useProgressStore((s) => s.position);
  const duration = useProgressStore((s) => s.duration);

  const c = size / 2;
  const r = c - BAND / 2;
  const inner = c - BAND; // artwork radius
  const artSize = inner * 2 - 12;

  const ratio = useSharedValue(0);
  const dragging = useSharedValue(false);
  const active = useSharedValue(false);
  const prev = useSharedValue(0);
  const lastBucket = useSharedValue(-1);
  const [scrubSeconds, setScrubSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (dragging.value) return;
    const target = duration > 0 ? Math.min(1, position / duration) : 0;
    // Linear tween between the 250ms status updates keeps the arc smooth.
    ratio.value = withTiming(target, { duration: 260, easing: Easing.linear });
  }, [position, duration, dragging, ratio]);

  const commit = useCallback((rt: number) => {
    const d = useProgressStore.getState().duration;
    setScrubSeconds(null);
    if (d > 0) void seek(rt * d);
  }, []);
  const onBegin = useCallback(() => tap(), []);
  const onTick = useCallback(() => tick(), []);
  const onScrub = useCallback(
    (rt: number) => {
      const d = useProgressStore.getState().duration;
      setScrubSeconds(Math.round(rt * d));
    },
    [],
  );

  const toRatio = (dx: number, dy: number) => {
    'worklet';
    // 0 at 12 o'clock, increasing clockwise.
    let a = Math.atan2(dx, -dy) / (2 * Math.PI);
    if (a < 0) a += 1;
    return a;
  };

  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      'worklet';
      const dx = e.x - c;
      const dy = e.y - c;
      const dist = Math.hypot(dx, dy);
      // Only the ring band scrubs; the artwork in the middle ignores touches.
      if (dist < inner - 4 || dist > c + 10) {
        active.value = false;
        return;
      }
      active.value = true;
      dragging.value = true;
      ratio.value = toRatio(dx, dy);
      prev.value = ratio.value;
      scheduleOnRN(onBegin);
      scheduleOnRN(onScrub, ratio.value);
    },
    onUpdate: (e) => {
      'worklet';
      if (!active.value) return;
      let next = toRatio(e.x - c, e.y - c);
      // Stop at the ends instead of wrapping around.
      if (prev.value > 0.75 && next < 0.25) next = 1;
      else if (prev.value < 0.25 && next > 0.75) next = 0;
      prev.value = next;
      ratio.value = next;
      const bucket = Math.floor(next * 20);
      if (bucket !== lastBucket.value) {
        lastBucket.value = bucket;
        scheduleOnRN(onTick);
      }
      scheduleOnRN(onScrub, next);
    },
    onFinalize: () => {
      'worklet';
      if (!active.value) return;
      active.value = false;
      dragging.value = false;
      lastBucket.value = -1;
      scheduleOnRN(commit, ratio.value);
    },
  });

  const playedProps = useAnimatedProps(() => ({
    d: wavePath(levels.value, ratio.value, c, r, WAVE_AMP, true),
  }));
  const restProps = useAnimatedProps(() => ({
    d: wavePath(levels.value, ratio.value, c, r, WAVE_AMP, false),
  }));
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + pulse.value * 0.045 }] }));

  // The waveform follows the real audio while the player is open and playing.
  // Where samples are unavailable it stays a calm, static trace.
  const isPlaying = usePlaybackStore((st) => st.isPlaying);
  const reduceMotion = useReducedMotion();
  useEffect(() => {
    if (reduceMotion || !isPlaying) {
      relaxLevels();
      return;
    }
    if (!startVisualizer()) relaxLevels();
  }, [isPlaying, seed, reduceMotion]);
  useEffect(() => () => stopVisualizer(), []);

  const chipStyle = useAnimatedStyle(() => {
    const angle = ratio.value * 2 * Math.PI;
    return {
      transform: [
        { translateX: c + r * Math.sin(angle) - CHIP_W / 2 },
        { translateY: c - r * Math.cos(angle) - CHIP_H / 2 },
        { scale: dragging.value ? 1.1 : 1 },
      ],
    };
  });

  const shown = scrubSeconds ?? position;
  const step = Math.max(5, duration * 0.05);

  return (
    <GestureDetector gesture={pan}>
      <View
        style={{ width: size, height: size }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ text: `${formatDuration(position)} of ${formatDuration(duration)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          void seek(e.nativeEvent.actionName === 'increment' ? position + step : position - step)
        }
      >
        <View
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: c,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        />
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <AnimatedPath
            animatedProps={restProps}
            stroke={colors.faint}
            strokeOpacity={0.6}
            strokeWidth={WAVE_STROKE}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
          <AnimatedPath
            animatedProps={playedProps}
            stroke={colors.accentSoft}
            strokeWidth={WAVE_STROKE}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill="none"
          />
        </Svg>

        <Animated.View
          pointerEvents="none"
          style={[{ position: 'absolute', left: c - artSize / 2, top: c - artSize / 2 }, pulseStyle]}
        >
          <Artwork uri={uri} seed={seed} size={artSize} radius={artSize / 2} />
        </Animated.View>

        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: 'absolute',
              left: 0,
              top: 0,
              width: CHIP_W,
              height: CHIP_H,
              borderRadius: CHIP_H / 2,
              backgroundColor: colors.elevated,
              borderWidth: 1,
              borderColor: colors.border,
              alignItems: 'center',
              justifyContent: 'center',
            },
            chipStyle,
          ]}
        >
          <Text variant="caption" weight="semibold" className="tabular-nums text-foreground">
            {formatDuration(shown)}
          </Text>
        </Animated.View>
      </View>
    </GestureDetector>
  );
}
