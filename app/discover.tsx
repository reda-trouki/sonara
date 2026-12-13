import { router } from 'expo-router';
import { Compass, WifiOff } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '@/components/music/Artwork';
import { MediaCard } from '@/components/music/MediaCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { TrackListSkeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { type Charts, GENRES, fetchCharts } from '@/services/discover/deezer';
import { formatDuration } from '@/utils/format';

const OPTIONS = GENRES.map((g) => ({ key: String(g.id), label: g.label }));

/** Opens Search on the Online tab with a ready-made query. */
const findOnline = (query: string) =>
  router.push({ pathname: '/search', params: { q: query, mode: 'online' } });

export default function DiscoverScreen() {
  const insets = useSafeAreaInsets();
  const [genre, setGenre] = useState('0');
  const [charts, setCharts] = useState<Charts | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ctrl = new AbortController();
    setCharts(null);
    setError(null);
    fetchCharts(Number(genre), ctrl.signal)
      .then((c) => {
        if (!ctrl.signal.aborted) setCharts(c);
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : 'Couldn’t load the charts.');
      });
    return () => ctrl.abort();
  }, [genre, attempt]);

  return (
    <Screen>
      <ScreenHeader title="Discover" />
      <View className="pb-2">
        <SegmentedTabs options={OPTIONS} value={genre} onChange={setGenre} />
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {error ? (
          <EmptyState
            icon={WifiOff}
            title="Charts unavailable"
            description={error}
            actionLabel="Try again"
            onAction={() => setAttempt((n) => n + 1)}
          />
        ) : !charts ? (
          <TrackListSkeleton rows={8} />
        ) : (
          <>
            {charts.artists.length > 0 ? (
              <>
                <SectionHeader title="Top artists" />
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerClassName="gap-3 px-5 pb-2">
                  {charts.artists.map((a) => (
                    <MediaCard key={a.id} title={a.name} artworkUri={a.artworkUrl} seed={a.id} size={112} round onPress={() => findOnline(a.name)} />
                  ))}
                </ScrollView>
              </>
            ) : null}

            <SectionHeader title="Trending songs" />
            <Text variant="caption" className="px-5 pb-2">
              Tap a song to look for it on Audius, Jamendo and the Internet Archive.
            </Text>
            {charts.tracks.length === 0 ? (
              <EmptyState icon={Compass} title="Nothing here yet" description="Try another genre." />
            ) : (
              charts.tracks.map((t, i) => (
                <Pressable
                  key={t.id}
                  onPress={() => findOnline(`${t.artist} ${t.title}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${t.title} by ${t.artist}. Find it online`}
                  className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
                >
                  <Text variant="label" className="w-6 text-center tabular-nums">{i + 1}</Text>
                  <Artwork uri={t.artworkUrl} seed={t.album || t.id} size={48} radius={8} />
                  <View className="flex-1">
                    <Text variant="body" weight="medium" numberOfLines={1}>{t.title}</Text>
                    <Text variant="label" numberOfLines={1}>{t.artist}</Text>
                  </View>
                  {t.duration > 0 ? <Text variant="caption" className="tabular-nums">{formatDuration(t.duration)}</Text> : null}
                </Pressable>
              ))
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
