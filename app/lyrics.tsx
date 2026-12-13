import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { MicVocal, Music2 } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { seek } from '@/services/audio/playbackService';
import { type LyricLine, type Lyrics, fetchLyrics } from '@/services/lyrics/lrclib';
import { selectCurrentTrack, usePlaybackStore, useProgressStore } from '@/stores/playbackStore';
import { useColors } from '@/theme';
import { cn } from '@/utils/cn';

type State =
  | { kind: 'loading' }
  | { kind: 'ready'; lyrics: Lyrics }
  | { kind: 'none' }
  | { kind: 'error'; message: string };

function activeIndex(lines: LyricLine[], position: number): number {
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if ((lines[mid]?.time ?? Infinity) <= position + 0.15) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

export default function LyricsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const track = usePlaybackStore(selectCurrentTrack);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const listRef = useRef<FlatList<LyricLine>>(null);
  const following = useRef(true);
  const resumeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const trackId = track?.id;
  useEffect(() => {
    if (!track) return;
    const ctrl = new AbortController();
    setState({ kind: 'loading' });
    fetchLyrics(track, ctrl.signal)
      .then((lyrics) => setState(lyrics && (lyrics.synced || lyrics.plain || lyrics.instrumental) ? { kind: 'ready', lyrics } : { kind: 'none' }))
      .catch((e: unknown) => {
        if (ctrl.signal.aborted) return;
        setState({ kind: 'error', message: e instanceof Error ? e.message : 'Couldn’t load lyrics.' });
      });
    return () => ctrl.abort();
    // Re-fetch only when the song changes or the user retries.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackId, attempt]);

  const synced = state.kind === 'ready' ? state.lyrics.synced : null;
  const position = useProgressStore((s) => s.position);
  const active = useMemo(() => (synced ? activeIndex(synced, position) : -1), [synced, position]);

  useEffect(() => {
    if (active < 0 || !following.current) return;
    listRef.current?.scrollToIndex({ index: active, viewPosition: 0.35, animated: true });
  }, [active]);

  const pauseFollow = useCallback(() => {
    following.current = false;
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
    resumeTimer.current = setTimeout(() => {
      following.current = true;
    }, 3500);
  }, []);
  useEffect(() => () => {
    if (resumeTimer.current) clearTimeout(resumeTimer.current);
  }, []);

  const body = () => {
    if (!track) return <EmptyState icon={MicVocal} title="Nothing playing" description="Start a song to see its lyrics." />;
    if (state.kind === 'loading') return <Text variant="label" className="px-6 pt-8 text-center">Looking for lyrics…</Text>;
    if (state.kind === 'error')
      return (
        <EmptyState
          icon={MicVocal}
          tone="error"
          title="Couldn’t load lyrics"
          description={state.message}
          actionLabel="Try again"
          onAction={() => setAttempt((n) => n + 1)}
        />
      );
    if (state.kind === 'none')
      return <EmptyState icon={MicVocal} title="No lyrics found" description="This song isn’t in the lyrics database yet." />;
    if (state.lyrics.instrumental && !synced && !state.lyrics.plain)
      return <EmptyState icon={MicVocal} title="Instrumental" description="This track has no lyrics." />;

    if (synced) {
      return (
        <FlatList
          ref={listRef}
          data={synced}
          keyExtractor={(_, i) => String(i)}
          onScrollBeginDrag={pauseFollow}
          onScrollToIndexFailed={(info) =>
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })
          }
          contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: insets.bottom + 160 }}
          renderItem={({ item, index }) => (
            <Pressable
              onPress={() => {
                following.current = true;
                void seek(item.time);
              }}
              accessibilityRole="button"
              accessibilityLabel={item.text || 'Instrumental break'}
              className="py-2.5"
            >
              {item.text ? (
                <Text
                  variant="display"
                  className={cn(index === active ? 'text-foreground' : 'text-faint')}
                  style={{ fontSize: 26, lineHeight: 34 }}
                >
                  {item.text}
                </Text>
              ) : (
                <Music2 size={24} color={colors.faint} />
              )}
            </Pressable>
          )}
        />
      );
    }
    return (
      <FlatList
        data={(state.lyrics.plain ?? '').split(/\r?\n/)}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 16, paddingBottom: insets.bottom + 160 }}
        ListHeaderComponent={<Text variant="caption" className="pb-3">Lyrics aren’t time-synced for this song.</Text>}
        renderItem={({ item }) => (
          <Text variant="body" className="py-0.5 text-foreground" style={{ fontSize: 18, lineHeight: 28 }}>
            {item || ' '}
          </Text>
        )}
      />
    );
  };

  return (
    <Screen>
      <ScreenHeader title={track ? track.title : 'Lyrics'} />
      {body()}
      <View className="items-center pb-3" style={{ paddingBottom: insets.bottom + 8 }}>
        <Text variant="caption">Lyrics from LRCLIB</Text>
      </View>
    </Screen>
  );
}
