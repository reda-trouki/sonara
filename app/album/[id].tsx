import { useLocalSearchParams } from 'expo-router';
import { CollectionScreen } from '@/components/music/CollectionScreen';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { getAlbum, getAlbumTracks } from '@/services/database/libraryRepository';

export default function AlbumScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useLibraryQuery(async () => {
    const [album, tracks] = await Promise.all([getAlbum(id), getAlbumTracks(id)]);
    return { album, tracks };
  }, [id]);
  const d = q.data;
  return (
    <CollectionScreen
      loading={q.loading && !d}
      error={q.error}
      notFound={!!d && !d.album}
      onRetry={q.refetch}
      title={d?.album?.title ?? ''}
      subtitle={d?.album?.artistName ?? 'Album'}
      artworkUri={d?.album?.artworkUri ?? d?.tracks[0]?.artworkUri ?? null}
      seed={id}
      tracks={d?.tracks ?? []}
      emptyTitle="No songs in this album"
      emptyDescription="Songs you import for this album will show up here."
    />
  );
}
