import { router, useLocalSearchParams } from 'expo-router';
import { ListMusic, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { EmptyState } from '@/components/ui/EmptyState';
import { SheetContainer } from '@/components/ui/SheetContainer';
import { Text } from '@/components/ui/Text';
import { TransitionFlatList } from '@/components/ui/TransitionList';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { addTracksToPlaylist, listPlaylists } from '@/services/database/playlistRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { toast } from '@/stores/uiStore';
import type { PlaylistWithMeta } from '@/types';
import { pluralize } from '@/utils/format';
import { success } from '@/utils/haptics';
import { useColors } from '@/theme';

export default function AddToPlaylistSheet() {
  const { trackId } = useLocalSearchParams<{ trackId: string }>();
  const colors = useColors();
  const { data: playlists } = useLibraryQuery(listPlaylists);
  const editable = (playlists ?? []).filter((p) => p.source !== 'spotify');

  const add = async (p: PlaylistWithMeta) => {
    if (!trackId) return;
    const added = await addTracksToPlaylist(p.id, [trackId]);
    bumpLibrary();
    success();
    toast.success(added > 0 ? `Added to ${p.name}` : `Already in ${p.name}`);
    router.back();
  };

  return (
    <SheetContainer title="Add to playlist" maxHeightFraction={0.7}>
      <Pressable
        onPress={() => router.replace({ pathname: '/sheets/playlist-editor', params: { addTrackId: trackId } })}
        accessibilityRole="button"
        accessibilityLabel="Create new playlist"
        className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
      >
        <View className="h-12 w-12 items-center justify-center rounded-sm bg-surface">
          <Plus size={22} color={colors.accentSoft} />
        </View>
        <Text variant="body" weight="semibold">
          New playlist
        </Text>
      </Pressable>
      {editable.length === 0 ? (
        <EmptyState
          icon={ListMusic}
          title="No playlists yet"
          description="Create one above and this track will be added to it."
        />
      ) : (
        <TransitionFlatList<PlaylistWithMeta>
          data={editable}
          keyExtractor={(p) => p.id}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => void add(item)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${pluralize(item.trackCount, 'track')}`}
              className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
            >
              <Artwork uri={item.artworkUri} seed={item.id} size={48} radius={8} />
              <View className="flex-1">
                <Text variant="body" weight="medium" numberOfLines={1}>
                  {item.name}
                </Text>
                <Text variant="label">{pluralize(item.trackCount, 'track')}</Text>
              </View>
            </Pressable>
          )}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingBottom: 8 }}
        />
      )}
    </SheetContainer>
  );
}
