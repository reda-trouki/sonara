import { router, useLocalSearchParams } from 'expo-router';
import { Clock, Search as SearchIcon, SearchX, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Keyboard, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { OnlineResults } from '@/components/music/OnlineResults';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { TrackRow } from '@/components/music/TrackRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Text } from '@/components/ui/Text';
import { playFromList } from '@/features/playback/actions';
import { useTabContentInset } from '@/hooks/useContentInset';
import { searchLibrary, type SearchResults } from '@/services/database/libraryRepository';
import { listPlaylists } from '@/services/database/playlistRepository';
import { useLibraryStore } from '@/stores/libraryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { glassStyle, useColors } from '@/theme';
import type { PlaylistWithMeta } from '@/types';
import { pluralize } from '@/utils/format';

interface Results extends SearchResults {
  playlists: PlaylistWithMeta[];
}

function Row({
  title,
  subtitle,
  uri,
  seed,
  round,
  onPress,
}: {
  title: string;
  subtitle: string;
  uri: string | null;
  seed: string;
  round?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${subtitle}`}
      className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
    >
      <Artwork uri={uri} seed={seed} size={48} radius={round ? 24 : 8} />
      <View className="flex-1">
        <Text variant="body" weight="medium" numberOfLines={1}>{title}</Text>
        <Text variant="label" numberOfLines={1}>{subtitle}</Text>
      </View>
    </Pressable>
  );
}

export default function SearchScreen() {
  const colors = useColors();
  const inset = useTabContentInset();
  const version = useLibraryStore((s) => s.version);
  const recent = useSettingsStore((s) => s.recentSearches);
  const { addRecentSearch, removeRecentSearch, clearRecentSearches } = useSettingsStore.getState();

  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'library' | 'online'>('library');

  // Discover (and other screens) can open Search on the Online tab with a query.
  const params = useLocalSearchParams<{ q?: string; mode?: string }>();
  useEffect(() => {
    if (params.mode === 'online') setMode('online');
    if (typeof params.q === 'string' && params.q) setQuery(params.q);
  }, [params.q, params.mode]);
  const [results, setResults] = useState<Results | null>(null);
  const [searching, setSearching] = useState(false);

  // Debounced local search across tracks, artists, albums and playlists.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    let cancelled = false;
    const timer = setTimeout(() => {
      void Promise.all([searchLibrary(q), listPlaylists()]).then(([base, lists]) => {
        if (cancelled) return;
        setResults({ ...base, playlists: lists.filter((p) => p.name.toLowerCase().includes(q.toLowerCase())) });
        setSearching(false);
      });
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, version]);

  const total = results ? results.tracks.length + results.artists.length + results.albums.length + results.playlists.length : 0;

  return (
    <Screen>
      <View className="px-5 pb-3 pt-3">
        <Text variant="display">Search</Text>
      </View>
      <View className="mx-5 h-12 flex-row items-center gap-2.5 rounded-md px-3.5" style={glassStyle(colors)}>
        <SearchIcon size={18} color={colors.faint} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => {
            addRecentSearch(query);
            Keyboard.dismiss();
          }}
          placeholder={mode === 'online' ? 'Search online or paste a YouTube link' : 'Songs, artists, albums, playlists'}
          placeholderTextColor={colors.faint}
          returnKeyType="search"
          autoCorrect={false}
          selectionColor={colors.accent}
          accessibilityLabel="Search your library"
          className="h-full flex-1 font-ui text-[16px] text-foreground"
        />
        {query ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
            <X size={18} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <View className="pb-1 pt-3">
        <SegmentedTabs
          options={[
            { key: 'library', label: 'My library' },
            { key: 'online', label: 'Online' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingBottom: inset }}
      >
        {mode === 'online' ? <OnlineResults query={query} onQueryChange={setQuery} /> : null}
        {mode === 'library' && !results && !searching ? (
          recent.length > 0 ? (
            <>
              <SectionHeader title="Recent searches" actionLabel="Clear" onAction={clearRecentSearches} />
              {recent.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setQuery(r)}
                  accessibilityRole="button"
                  accessibilityLabel={`Search for ${r}`}
                  className="h-12 flex-row items-center gap-3 px-5 active:bg-surface"
                >
                  <Clock size={18} color={colors.faint} />
                  <Text variant="body" className="flex-1">{r}</Text>
                  <Pressable onPress={() => removeRecentSearch(r)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Remove ${r} from recent searches`}>
                    <X size={16} color={colors.faint} />
                  </Pressable>
                </Pressable>
              ))}
            </>
          ) : (
            <EmptyState
              icon={SearchIcon}
              title="Search your library"
              description="Find songs, artists, albums and playlists you’ve saved on this device."
            />
          )
        ) : null}

        {mode === 'library' && results && total === 0 && !searching ? (
          <EmptyState
            icon={SearchX}
            title={`No results for “${query.trim()}”`}
            description="Check the spelling, or try an artist or album name."
          />
        ) : null}

        {mode === 'library' && results && results.tracks.length > 0 ? (
          <>
            <SectionHeader title="Songs" />
            {results.tracks.slice(0, 8).map((t) => (
              <TrackRow
                key={t.id}
                track={t}
                showAlbum
                onPress={(tr) => {
                  addRecentSearch(query);
                  void playFromList(results.tracks, tr);
                }}
                onMore={(tr) => router.push({ pathname: '/sheets/track-actions', params: { trackId: tr.id } })}
              />
            ))}
          </>
        ) : null}
        {mode === 'library' && results && results.artists.length > 0 ? (
          <>
            <SectionHeader title="Artists" />
            {results.artists.slice(0, 5).map((a) => (
              <Row key={a.id} title={a.name} subtitle={pluralize(a.trackCount, 'song')} uri={a.artworkUri} seed={a.id} round onPress={() => router.push(`/artist/${a.id}`)} />
            ))}
          </>
        ) : null}
        {mode === 'library' && results && results.albums.length > 0 ? (
          <>
            <SectionHeader title="Albums" />
            {results.albums.slice(0, 5).map((a) => (
              <Row key={a.id} title={a.title} subtitle={a.artistName ?? 'Album'} uri={a.artworkUri} seed={a.id} onPress={() => router.push(`/album/${a.id}`)} />
            ))}
          </>
        ) : null}
        {mode === 'library' && results && results.playlists.length > 0 ? (
          <>
            <SectionHeader title="Playlists" />
            {results.playlists.slice(0, 5).map((p) => (
              <Row key={p.id} title={p.name} subtitle={pluralize(p.trackCount, 'track')} uri={p.artworkUri} seed={p.id} onPress={() => router.push(`/playlist/${p.id}`)} />
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
