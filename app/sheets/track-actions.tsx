import { router, useLocalSearchParams } from 'expo-router';
import {
  Disc3,
  Download,
  Heart,
  ListEnd,
  ListPlus,
  ListStart,
  Mic2,
  MinusCircle,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { View } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { ActionRow } from '@/components/ui/ActionRow';
import { SheetContainer } from '@/components/ui/SheetContainer';
import { Text } from '@/components/ui/Text';
import { removeDownload, removeTrackFromLibrary, toggleFavorite } from '@/features/library/actions';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import { addToQueue, isPlayable, playNext } from '@/services/audio/playbackService';
import { parseCatalogId } from '@/services/catalog';
import { enqueueDownload } from '@/services/downloads/downloadManager';
import { removeTrackFromPlaylist } from '@/services/database/playlistRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { getTrack } from '@/services/database/trackRepository';
import { toast } from '@/stores/uiStore';
import * as haptics from '@/utils/haptics';

export default function TrackActionsSheet() {
  const { trackId, playlistId } = useLocalSearchParams<{ trackId: string; playlistId?: string }>();
  const { data: track } = useLibraryQuery(() => getTrack(trackId ?? ''), [trackId]);

  if (!track) {
    return (
      <SheetContainer>
        <View className="h-40" />
      </SheetContainer>
    );
  }

  const playable = isPlayable(track);
  const downloaded = track.downloadStatus === 'downloaded' && !!track.localFilePath;
  const catalog = parseCatalogId(track.externalId);
  const canDownload = !downloaded && track.source !== 'local-import' && track.source !== 'device' && (catalog ? catalog.provider.supportsDownload : true);
  const close = () => router.back();

  return (
    <SheetContainer>
      <View className="flex-row items-center gap-3 px-5 pb-3 pt-2">
        <Artwork uri={track.artworkUri} seed={track.album ?? track.title} size={52} radius={8} />
        <View className="flex-1">
          <Text variant="heading" numberOfLines={1}>
            {track.title}
          </Text>
          <Text variant="label" numberOfLines={1}>
            {track.artist}
          </Text>
          {track.licenseLabel ? (
            <Text variant="caption" numberOfLines={1}>
              {track.licenseLabel}
            </Text>
          ) : null}
        </View>
      </View>
      <View className="h-px bg-border" />

      {playable ? (
        <>
          <ActionRow
            icon={ListStart}
            label="Play next"
            onPress={() => {
              playNext([track]);
              toast.success('Playing next');
              close();
            }}
          />
          <ActionRow
            icon={ListEnd}
            label="Add to queue"
            onPress={() => {
              addToQueue([track]);
              toast.success('Added to queue');
              close();
            }}
          />
        </>
      ) : null}
      <ActionRow
        icon={Heart}
        label={track.isFavorite ? 'Remove from favorites' : 'Add to favorites'}
        onPress={() => {
          void toggleFavorite(track).then((on) => toast.success(on ? 'Added to favorites' : 'Removed from favorites'));
          close();
        }}
      />
      {playlistId ? (
        <ActionRow
          icon={MinusCircle}
          label="Remove from this playlist"
          onPress={() => {
            void removeTrackFromPlaylist(playlistId, track.id).then(() => {
              bumpLibrary();
              toast.info('Removed from playlist');
            });
            close();
          }}
        />
      ) : null}
      <ActionRow
        icon={ListPlus}
        label="Add to playlist"
        onPress={() => router.replace({ pathname: '/sheets/add-to-playlist', params: { trackId: track.id } })}
      />
      {track.artistId ? (
        <ActionRow icon={Mic2} label="Go to artist" onPress={() => router.replace(`/artist/${track.artistId}`)} />
      ) : null}
      {track.albumId ? (
        <ActionRow icon={Disc3} label="Go to album" onPress={() => router.replace(`/album/${track.albumId}`)} />
      ) : null}
      {canDownload ? (
        <ActionRow
          icon={Download}
          label={catalog ? 'Download for offline' : 'Download if available'}
          hint="Only saves audio when the source allows it"
          onPress={() => {
            void enqueueDownload(track).then((added) =>
              toast.info(added ? 'Looking for an authorized source…' : 'Already queued'),
            );
            close();
          }}
        />
      ) : null}
      {downloaded && track.source !== 'local-import' && track.source !== 'device' ? (
        <ActionRow
          icon={XCircle}
          label="Remove download"
          onPress={() => {
            void removeDownload(track).then(() => toast.info('Download removed'));
            close();
          }}
        />
      ) : null}
      <ActionRow
        icon={Trash2}
        label={track.source === 'device' ? 'Hide from Sonara' : 'Delete from library'}
        destructive
        onPress={() => {
          haptics.warning();
          void removeTrackFromLibrary(track).then(() => toast.info(track.source === 'device' ? `Hid “${track.title}”` : `Deleted “${track.title}”`));
          close();
        }}
      />
    </SheetContainer>
  );
}
