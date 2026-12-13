import { router } from 'expo-router';
import {
  Compass,
  Download,
  FolderPlus,
  Heart,
  type LucideIcon,
  Search,
  Settings,
  Shuffle,
} from 'lucide-react-native';
import { FlatList, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { MediaCard } from '@/components/music/MediaCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Skeleton } from '@/components/ui/Skeleton';
import { Text } from '@/components/ui/Text';
import { playAll, playFromList } from '@/features/playback/actions';
import { useTabContentInset } from '@/hooks/useContentInset';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { getRecentlyPlayed } from '@/services/database/libraryRepository';
import { listPlaylists } from '@/services/database/playlistRepository';
import { listTracks } from '@/services/database/trackRepository';
import { glassStyle, useColors } from '@/theme';
import type { PlaylistWithMeta, Track } from '@/types';
import { greeting, pluralize } from '@/utils/format';
import { tap } from '@/utils/haptics';

const CARD = 152;
const GUTTER = 20;
const GAP = 12;

function HorizontalRail<T>({
  data,
  render,
}: {
  data: readonly T[];
  render: (item: T) => React.ReactElement;
}) {
  return (
    <FlatList
      horizontal
      data={data}
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-4 px-5"
      keyExtractor={(_, i) => String(i)}
      renderItem={({ item }) => render(item)}
    />
  );
}

interface ShortcutProps {
  icon: LucideIcon;
  label: string;
  hint?: string;
  width: number;
  onPress: () => void;
}

function Shortcut({ icon: Icon, label, hint, width, onPress }: ShortcutProps) {
  const colors = useColors();
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={hint ? `${label}, ${hint}` : label}
      className="h-16 flex-row items-center gap-3 rounded-lg px-3 active:opacity-70"
      style={[{ width }, glassStyle(colors)]}
    >
      <View className="h-10 w-10 items-center justify-center rounded-md" style={{ backgroundColor: `${colors.accent}1F` }}>
        <Icon size={20} color={colors.accentSoft} strokeWidth={2} />
      </View>
      <View className="flex-1">
        <Text variant="body" weight="semibold" numberOfLines={1}>
          {label}
        </Text>
        {hint ? (
          <Text variant="caption" numberOfLines={1}>
            {hint}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const inset = useTabContentInset();
  const { width } = useWindowDimensions();
  const tile = (width - GUTTER * 2 - GAP) / 2;

  const recent = useLibraryQuery(() => getRecentlyPlayed(12));
  const playlists = useLibraryQuery(listPlaylists);
  const downloaded = useLibraryQuery(() => listTracks({ playableOnly: true, sort: 'recent' }));

  const loading = recent.loading && playlists.loading && downloaded.loading;
  const downloadedTracks = downloaded.data ?? [];
  const lists = playlists.data ?? [];
  const nothingYet = !loading && downloadedTracks.length === 0 && lists.length === 0;
  const recentTracks = recent.data ?? [];

  const openTrack = (list: readonly Track[]) => (t: Track) => void playFromList(list, t);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: inset }} showsVerticalScrollIndicator={false}>
        <View className="flex-row items-center justify-between px-5 pb-1 pt-4">
          <View className="flex-1 pr-4">
            <Text variant="display" numberOfLines={1}>
              {greeting()}
            </Text>
            {!loading ? (
              <Text variant="label" className="pt-0.5">
                {pluralize(downloadedTracks.length, 'song')} · {pluralize(lists.length, 'playlist')}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => {
              tap();
              router.push('/settings');
            }}
            accessibilityRole="button"
            accessibilityLabel="Open settings"
            className="h-11 w-11 items-center justify-center rounded-full active:opacity-70"
            style={glassStyle(colors)}
          >
            <Settings size={20} color={colors.muted} strokeWidth={1.75} />
          </Pressable>
        </View>

        {/* Shortcuts */}
        <View className="mt-5 flex-row flex-wrap px-5" style={{ gap: GAP }}>
          {downloadedTracks.length > 0 ? (
            <Shortcut
              icon={Shuffle}
              label="Shuffle"
              hint={pluralize(downloadedTracks.length, 'song')}
              width={tile}
              onPress={() => void playAll(downloadedTracks, true)}
            />
          ) : (
            <Shortcut
              icon={Search}
              label="Find music"
              hint="Search online"
              width={tile}
              onPress={() => router.push({ pathname: '/search', params: { mode: 'online' } })}
            />
          )}
          <Shortcut icon={Heart} label="Favorites" width={tile} onPress={() => router.push('/library')} />
          <Shortcut icon={Compass} label="Discover" hint="Trending" width={tile} onPress={() => router.push('/discover')} />
          <Shortcut icon={Download} label="Downloads" width={tile} onPress={() => router.push('/downloads')} />
        </View>

        {loading ? (
          <View className="gap-3 px-5 pt-8">
            <Skeleton height={22} width={160} />
            <View className="flex-row gap-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} width={CARD} height={CARD} radius={14} />
              ))}
            </View>
          </View>
        ) : null}

        {nothingYet ? (
          <EmptyState
            icon={FolderPlus}
            title="Start your library"
            description="Add songs from your phone, search online sources, or browse what's trending."
            actionLabel="Find music"
            onAction={() => router.push({ pathname: '/search', params: { mode: 'online' } })}
          />
        ) : null}

        {recentTracks.length > 0 ? (
          <>
            <SectionHeader title="Jump back in" />
            <HorizontalRail
              data={recentTracks}
              render={(t: Track) => (
                <MediaCard
                  title={t.title}
                  subtitle={t.artist}
                  artworkUri={t.artworkUri}
                  seed={t.album ?? t.title}
                  size={CARD}
                  onPress={() => openTrack(recentTracks)(t)}
                />
              )}
            />
          </>
        ) : null}

        {lists.length > 0 ? (
          <>
            <SectionHeader title="Your playlists" actionLabel="See all" onAction={() => router.push('/library')} />
            <HorizontalRail
              data={lists.slice(0, 10)}
              render={(p: PlaylistWithMeta) => (
                <MediaCard
                  title={p.name}
                  subtitle={pluralize(p.trackCount, 'track')}
                  artworkUri={p.artworkUri}
                  seed={p.id}
                  size={CARD}
                  onPress={() => router.push(`/playlist/${p.id}`)}
                />
              )}
            />
          </>
        ) : null}

        {downloadedTracks.length > 0 ? (
          <>
            <SectionHeader title="Downloaded" actionLabel="See all" onAction={() => router.push('/library')} />
            <HorizontalRail
              data={downloadedTracks.slice(0, 12)}
              render={(t: Track) => (
                <MediaCard
                  title={t.title}
                  subtitle={t.artist}
                  artworkUri={t.artworkUri}
                  seed={t.album ?? t.title}
                  size={CARD}
                  onPress={() => openTrack(downloadedTracks)(t)}
                />
              )}
            />
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
