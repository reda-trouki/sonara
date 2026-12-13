import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { AlertCircle, Music2 } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { playAll, playFromList } from '@/features/playback/actions';
import type { Track } from '@/types';
import { pluralize, formatDuration } from '@/utils/format';
import { EmptyState } from '../ui/EmptyState';
import { Screen } from '../ui/Screen';
import { ScreenHeader } from '../ui/ScreenHeader';
import { TrackListSkeleton } from '../ui/Skeleton';
import { CollectionHeader } from './CollectionHeader';
import { TrackRow } from './TrackRow';

interface Props {
  loading: boolean;
  error: string | null;
  notFound: boolean;
  onRetry: () => void;
  title: string;
  subtitle: string;
  artworkUri: string | null;
  seed: string;
  round?: boolean;
  tracks: Track[];
  headerRight?: ReactNode;
  emptyTitle: string;
  emptyDescription: string;
  /** Extra content under the hero (e.g. an artist's albums). */
  extra?: ReactNode;
  showAlbum?: boolean;
  /** Set on playlist screens so the track menu can offer "Remove from playlist". */
  playlistId?: string;
}

/** Shared layout for playlist, album and artist screens. */
export function CollectionScreen(p: Props) {
  const insets = useSafeAreaInsets();
  const total = p.tracks.reduce((sum, t) => sum + (t.duration || 0), 0);
  const meta = p.tracks.length ? `${pluralize(p.tracks.length, 'song')} · ${formatDuration(total)}` : undefined;

  if (p.error || p.notFound) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState
          icon={AlertCircle}
          tone="error"
          title={p.notFound ? 'This item no longer exists' : 'Couldn’t load this screen'}
          description={p.notFound ? 'It may have been deleted.' : (p.error ?? '')}
          actionLabel={p.notFound ? 'Go back' : 'Try again'}
          onAction={p.notFound ? () => router.back() : p.onRetry}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader right={p.headerRight} />
      {p.loading ? (
        <TrackListSkeleton />
      ) : (
        <FlashList
          data={p.tracks}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 96 }}
          ListHeaderComponent={
            <>
              <CollectionHeader
                title={p.title}
                subtitle={p.subtitle}
                meta={meta}
                artworkUri={p.artworkUri}
                seed={p.seed}
                round={p.round}
                onPlay={() => void playAll(p.tracks, false)}
                onShuffle={() => void playAll(p.tracks, true)}
              />
              {p.extra}
            </>
          }
          ListEmptyComponent={
            <EmptyState icon={Music2} title={p.emptyTitle} description={p.emptyDescription} />
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              showAlbum={p.showAlbum}
              onPress={(t) => void playFromList(p.tracks, t)}
              onMore={(t) => router.push({
                  pathname: '/sheets/track-actions',
                  params: p.playlistId ? { trackId: t.id, playlistId: p.playlistId } : { trackId: t.id },
                })}
            />
          )}
        />
      )}
    </Screen>
  );
}
