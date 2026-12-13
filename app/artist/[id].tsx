import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { CollectionScreen } from '@/components/music/CollectionScreen';
import { MediaCard } from '@/components/music/MediaCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { getArtist, getArtistAlbums, getArtistTracks } from '@/services/database/libraryRepository';
import { pluralize } from '@/utils/format';

export default function ArtistScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useLibraryQuery(async () => {
    const [artist, tracks, albums] = await Promise.all([getArtist(id), getArtistTracks(id), getArtistAlbums(id)]);
    return { artist, tracks, albums };
  }, [id]);
  const d = q.data;
  return (
    <CollectionScreen
      loading={q.loading && !d}
      error={q.error}
      notFound={!!d && !d.artist}
      onRetry={q.refetch}
      title={d?.artist?.name ?? ''}
      subtitle={d ? pluralize(d.tracks.length, 'song') : ''}
      artworkUri={d?.artist?.artworkUri ?? d?.tracks[0]?.artworkUri ?? null}
      seed={id}
      round
      showAlbum
      tracks={d?.tracks ?? []}
      emptyTitle="No songs yet"
      emptyDescription="Songs by this artist will show up here."
      extra={
        d && d.albums.length > 0 ? (
          <View>
            <SectionHeader title="Albums" />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="gap-3 px-5 pb-2">
              {d.albums.map((a) => (
                <MediaCard
                  key={a.id}
                  title={a.title}
                  subtitle={pluralize(a.trackCount, 'song')}
                  artworkUri={a.artworkUri}
                  seed={a.id}
                  onPress={() => router.push(`/album/${a.id}`)}
                />
              ))}
            </ScrollView>
          </View>
        ) : null
      }
    />
  );
}
