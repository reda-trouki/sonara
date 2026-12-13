import { router, useLocalSearchParams } from 'expo-router';
import { MoreVertical } from 'lucide-react-native';
import { Alert } from 'react-native';
import { CollectionScreen } from '@/components/music/CollectionScreen';
import { IconButton } from '@/components/ui/IconButton';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import {
  deletePlaylist,
  getPlaylist,
  getPlaylistCoverUris,
  getPlaylistTracks,
} from '@/services/database/playlistRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { toast } from '@/stores/uiStore';

export default function PlaylistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useLibraryQuery(async () => {
    const [playlist, tracks, covers] = await Promise.all([
      getPlaylist(id),
      getPlaylistTracks(id),
      getPlaylistCoverUris(id),
    ]);
    return { playlist, tracks, cover: covers[0] ?? null };
  }, [id]);
  const d = q.data;
  const playlist = d?.playlist ?? null;

  const menu = () => {
    if (!playlist) return;
    Alert.alert(playlist.name, undefined, [
      {
        text: 'Rename',
        onPress: () =>
          router.push({ pathname: '/sheets/playlist-editor', params: { playlistId: playlist.id, name: playlist.name } }),
      },
      {
        text: 'Delete playlist',
        style: 'destructive',
        onPress: () =>
          Alert.alert(`Delete “${playlist.name}”?`, 'The playlist is removed. The songs stay in your library.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete playlist',
              style: 'destructive',
              onPress: () => {
                router.back();
                void deletePlaylist(playlist.id).then(() => {
                  bumpLibrary();
                  toast.info('Playlist deleted');
                });
              },
            },
          ]),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  return (
    <CollectionScreen
      loading={q.loading && !d}
      error={q.error}
      notFound={!!d && !d.playlist}
      onRetry={q.refetch}
      title={playlist?.name ?? ''}
      subtitle={playlist?.description ?? 'Playlist'}
      artworkUri={playlist?.artworkUri ?? d?.cover ?? null}
      seed={id}
      tracks={d?.tracks ?? []}
      playlistId={id}
      headerRight={playlist ? <IconButton icon={MoreVertical} label="Playlist options" onPress={menu} /> : undefined}
      showAlbum
      emptyTitle="This playlist is empty"
      emptyDescription="Add songs from any track’s menu."
    />
  );
}
