import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Disc3, ListMusic, Mic2, MoreHorizontal, Music2, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { ActionSheetIOS, Alert, Platform, Pressable, View } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { MediaCard } from '@/components/music/MediaCard';
import { TrackRow } from '@/components/music/TrackRow';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { SegmentedTabs } from '@/components/ui/SegmentedTabs';
import { Text } from '@/components/ui/Text';
import { TrackListSkeleton } from '@/components/ui/Skeleton';
import { deviceMusicSupported } from '@/features/library/deviceMusic';
import { playFromList } from '@/features/playback/actions';
import { useTabContentInset } from '@/hooks/useContentInset';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { listAlbums, listArtists } from '@/services/database/libraryRepository';
import { deletePlaylist, listPlaylists } from '@/services/database/playlistRepository';
import { listTracks } from '@/services/database/trackRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { toast } from '@/stores/uiStore';
import type { AlbumWithMeta, ArtistWithMeta, PlaylistWithMeta, SortKey, Track } from '@/types';
import { cn } from '@/utils/cn';
import { pluralize } from '@/utils/format';
import { tap } from '@/utils/haptics';

type Tab = 'playlists' | 'albums' | 'artists' | 'songs';
type SongFilter = 'all' | 'downloaded' | 'favorites';

const TABS = [
  { key: 'playlists', label: 'Playlists' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artists' },
  { key: 'songs', label: 'Songs' },
] as const;

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: 'Recent' },
  { key: 'title', label: 'A–Z' },
  { key: 'artist', label: 'Artist' },
];

const SONG_FILTERS: { key: SongFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'downloaded', label: 'Downloaded' },
  { key: 'favorites', label: 'Favorites' },
];

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      className={cn(
        'h-9 items-center justify-center rounded-full border px-3.5',
        selected ? 'border-accent bg-accent/15' : 'border-glass-border bg-white/5',
      )}
    >
      <Text variant="label" weight="medium" className={selected ? 'text-accent-soft' : undefined}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function LibraryScreen() {
  const inset = useTabContentInset();
  const [tab, setTab] = useState<Tab>('playlists');
  const [sort, setSort] = useState<SortKey>('recent');
  const [songFilter, setSongFilter] = useState<SongFilter>('all');

  const playlists = useLibraryQuery(listPlaylists);
  const albums = useLibraryQuery(listAlbums);
  const artists = useLibraryQuery(listArtists);
  const songs = useLibraryQuery(
    () =>
      listTracks({
        sort,
        playableOnly: songFilter === 'downloaded',
        favoritesOnly: songFilter === 'favorites',
      }),
    [sort, songFilter],
  );

  const sortedPlaylists = useMemo(() => {
    const list = [...(playlists.data ?? [])];
    if (sort === 'title' || sort === 'artist') list.sort((a, b) => a.name.localeCompare(b.name));
    return list; // 'recent' is already newest first from the query
  }, [playlists.data, sort]);

  const confirmDelete = (p: PlaylistWithMeta) =>
    Alert.alert(`Delete “${p.name}”?`, 'The playlist is removed. The songs stay in your library.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete playlist',
        style: 'destructive',
        onPress: () => {
          void deletePlaylist(p.id).then(() => {
            bumpLibrary();
            toast.info('Playlist deleted');
          });
        },
      },
    ]);

  const playlistMenu = (p: PlaylistWithMeta) => {
    const rename = () =>
      router.push({ pathname: '/sheets/playlist-editor', params: { playlistId: p.id, name: p.name } });
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Rename', 'Delete playlist', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2, title: p.name },
        (i) => {
          if (i === 0) rename();
          if (i === 1) confirmDelete(p);
        },
      );
    } else {
      Alert.alert(p.name, undefined, [
        { text: 'Rename', onPress: rename },
        { text: 'Delete playlist', style: 'destructive', onPress: () => confirmDelete(p) },
        { text: 'Cancel', style: 'cancel' },
      ]);
    }
  };

  const showSort = tab !== 'artists' && tab !== 'albums';
  const listPadding = { paddingBottom: inset };

  return (
    <Screen>
      <View className="flex-row items-center justify-between px-5 pb-3 pt-3">
        <Text variant="display">Library</Text>
        <IconButton
          icon={Plus}
          label="Create playlist"
          filled
          onPress={() => router.push('/sheets/playlist-editor')}
        />
      </View>
      <SegmentedTabs options={TABS} value={tab} onChange={setTab} />

      {showSort ? (
        <View className="flex-row flex-wrap gap-2 px-5 pt-4">
          {SORTS.filter((s) => (tab === 'playlists' ? s.key !== 'artist' : true)).map((s) => (
            <Chip key={s.key} label={s.label} selected={sort === s.key} onPress={() => setSort(s.key)} />
          ))}
          {tab === 'songs' ? <View className="mx-1 w-px self-stretch bg-border" /> : null}
          {tab === 'songs'
            ? SONG_FILTERS.map((f) => (
                <Chip key={f.key} label={f.label} selected={songFilter === f.key} onPress={() => setSongFilter(f.key)} />
              ))
            : null}
        </View>
      ) : null}

      <View className="mt-3 flex-1">
        {tab === 'playlists' ? (
          playlists.loading && !playlists.data ? (
            <TrackListSkeleton />
          ) : sortedPlaylists.length === 0 ? (
            <EmptyState
              icon={ListMusic}
              title="No playlists yet"
              description="Create a playlist, or import one from Spotify."
              actionLabel="Create playlist"
              onAction={() => router.push('/sheets/playlist-editor')}
            />
          ) : (
            <FlashList<PlaylistWithMeta>
              data={sortedPlaylists}
              keyExtractor={(p) => p.id}
              contentContainerStyle={listPadding}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => router.push(`/playlist/${item.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${pluralize(item.trackCount, 'track')}`}
                  className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
                >
                  <Artwork uri={item.artworkUri} seed={item.id} size={48} radius={8} />
                  <View className="flex-1">
                    <Text variant="body" weight="medium" numberOfLines={1}>{item.name}</Text>
                    <Text variant="label">
                      {pluralize(item.trackCount, 'track')}
                      {item.source === 'spotify' ? ' · From Spotify' : ''}
                    </Text>
                  </View>
                  <IconButton icon={MoreHorizontal} label={`Options for ${item.name}`} tone="muted" onPress={() => playlistMenu(item)} />
                </Pressable>
              )}
            />
          )
        ) : null}

        {tab === 'albums' ? (
          (albums.data?.length ?? 0) === 0 ? (
            <EmptyState icon={Disc3} title="No albums yet" description="Albums appear once your tracks include album details." />
          ) : (
            <FlashList<AlbumWithMeta>
              data={albums.data}
              numColumns={2}
              keyExtractor={(a) => a.id}
              contentContainerStyle={{ ...listPadding, paddingHorizontal: 12 }}
              renderItem={({ item }) => (
                <View className="items-center pb-5">
                  <MediaCard
                    title={item.title}
                    subtitle={item.artistName ?? undefined}
                    artworkUri={item.artworkUri}
                    seed={item.id}
                    size={156}
                    onPress={() => router.push(`/album/${item.id}`)}
                  />
                </View>
              )}
            />
          )
        ) : null}

        {tab === 'artists' ? (
          (artists.data?.length ?? 0) === 0 ? (
            <EmptyState icon={Mic2} title="No artists yet" description="Artists appear as you import music." />
          ) : (
            <FlashList<ArtistWithMeta>
              data={artists.data}
              numColumns={2}
              keyExtractor={(a) => a.id}
              contentContainerStyle={{ ...listPadding, paddingHorizontal: 12 }}
              renderItem={({ item }) => (
                <View className="items-center pb-5">
                  <MediaCard
                    title={item.name}
                    subtitle={pluralize(item.trackCount, 'song')}
                    artworkUri={item.artworkUri}
                    seed={item.id}
                    size={132}
                    round
                    onPress={() => router.push(`/artist/${item.id}`)}
                  />
                </View>
              )}
            />
          )
        ) : null}

        {tab === 'songs' ? (
          songs.loading && !songs.data ? (
            <TrackListSkeleton />
          ) : (songs.data?.length ?? 0) === 0 ? (
            <EmptyState
              icon={Music2}
              title={songFilter === 'all' ? 'No songs yet' : 'Nothing matches this filter'}
              description={
                songFilter === 'all'
                  ? deviceMusicSupported
                    ? 'Show the music already on your phone, or search for music online.'
                    : 'Choose audio files from your device, or search for music online.'
                  : 'Try another filter to see more of your library.'
              }
              actionLabel={
                songFilter !== 'all' ? 'Show all songs' : deviceMusicSupported ? 'Show music on this phone' : 'Choose audio files'
              }
              onAction={() => {
                if (songFilter !== 'all') setSongFilter('all');
                else if (deviceMusicSupported) router.push('/settings');
                else router.push('/downloads');
              }}
            />
          ) : (
            <FlashList<Track>
              data={songs.data}
              keyExtractor={(t) => t.id}
              contentContainerStyle={listPadding}
              renderItem={({ item }) => (
                <TrackRow
                  track={item}
                  showAlbum
                  onPress={(t) => void playFromList(songs.data ?? [], t)}
                  onMore={(t) => router.push({ pathname: '/sheets/track-actions', params: { trackId: t.id } })}
                />
              )}
            />
          )
        ) : null}
      </View>
    </Screen>
  );
}
