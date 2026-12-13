import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { SheetContainer } from '@/components/ui/SheetContainer';
import { Text } from '@/components/ui/Text';
import { applyPlaybackRate } from '@/services/audio/playbackService';
import { cancelSleepTimer, sleepAtEndOfTrack, startSleepTimer } from '@/services/audio/sleepTimer';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSleepStore } from '@/stores/sleepStore';
import { toast } from '@/stores/uiStore';
import { cn } from '@/utils/cn';
import { tap } from '@/utils/haptics';

const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
const SLEEP_MINUTES = [5, 15, 30, 45, 60] as const;

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      className={cn(
        'min-h-11 items-center justify-center rounded-full border px-4',
        selected ? 'border-accent bg-accent' : 'border-glass-border bg-white/5',
      )}
    >
      <Text variant="label" weight="medium" className={selected ? 'text-accent-ink' : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}

function useCountdown(endsAt: number | null): string | null {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!endsAt) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [endsAt]);
  if (!endsAt) return null;
  const s = Math.max(0, Math.round((endsAt - now) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function PlayerToolsSheet() {
  const rate = useSettingsStore((s) => s.playbackRate);
  const setRate = useSettingsStore((s) => s.setPlaybackRate);
  const endsAt = useSleepStore((s) => s.endsAt);
  const atEnd = useSleepStore((s) => s.atEndOfTrack);
  const left = useCountdown(endsAt);

  return (
    <SheetContainer title="Playback">
      <View className="gap-5 px-5 pb-2 pt-1">
        <View className="gap-2">
          <Text variant="label">Speed</Text>
          <View className="flex-row flex-wrap gap-2">
            {RATES.map((r) => (
              <Chip
                key={r}
                label={`${r}×`}
                selected={rate === r}
                onPress={() => {
                  setRate(r);
                  applyPlaybackRate(r);
                }}
              />
            ))}
          </View>
        </View>

        <View className="gap-2">
          <View className="flex-row items-center justify-between">
            <Text variant="label">Sleep timer</Text>
            {left ? <Text variant="label" className="tabular-nums text-accent-soft">Stops in {left}</Text> : null}
            {atEnd ? <Text variant="label" className="text-accent-soft">Stops after this song</Text> : null}
          </View>
          <View className="flex-row flex-wrap gap-2">
            {SLEEP_MINUTES.map((m) => (
              <Chip
                key={m}
                label={`${m} min`}
                selected={!!endsAt && Math.abs((endsAt - Date.now()) / 60_000 - m) < 0.1}
                onPress={() => {
                  startSleepTimer(m);
                  toast.success(`Music will fade out in ${m} min`);
                }}
              />
            ))}
            <Chip
              label="End of song"
              selected={atEnd}
              onPress={() => {
                sleepAtEndOfTrack();
                toast.success('Music will stop after this song');
              }}
            />
            {endsAt || atEnd ? (
              <Chip label="Turn off" selected={false} onPress={() => cancelSleepTimer()} />
            ) : null}
          </View>
        </View>
      </View>
    </SheetContainer>
  );
}
