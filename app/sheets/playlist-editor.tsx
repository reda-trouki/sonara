import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Shuffle } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { VINYL_PREFIX, newVinylSeed } from '@/components/music/VinylArt';
import { Button } from '@/components/ui/Button';
import { SheetContainer } from '@/components/ui/SheetContainer';
import { Text } from '@/components/ui/Text';
import {
  addTracksToPlaylist,
  createPlaylist,
  renamePlaylist,
} from '@/services/database/playlistRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { toast } from '@/stores/uiStore';
import { useColors } from '@/theme';
import { success } from '@/utils/haptics';

/** Create (no params) or rename (?playlistId=&name=). `addTrackId` adds a track after creating. */
export default function PlaylistEditorSheet() {
  const colors = useColors();
  const params = useLocalSearchParams<{ playlistId?: string; name?: string; addTrackId?: string }>();
  const renaming = Boolean(params.playlistId);
  const [name, setName] = useState(params.name ?? '');
  const [busy, setBusy] = useState(false);
  const [coverSeed, setCoverSeed] = useState(newVinylSeed);
  const trimmed = name.trim();
  const tooLong = trimmed.length > 60;
  const error = tooLong ? 'Keep the name under 60 characters.' : null;

  const submit = async () => {
    if (!trimmed || tooLong || busy) return;
    setBusy(true);
    try {
      if (params.playlistId) {
        await renamePlaylist(params.playlistId, trimmed);
        toast.success('Playlist renamed');
      } else {
        const created = await createPlaylist({ name: trimmed, artworkUri: `${VINYL_PREFIX}${coverSeed}` });
        if (params.addTrackId) await addTracksToPlaylist(created.id, [params.addTrackId]);
        toast.success(params.addTrackId ? `Added to ${trimmed}` : `Created ${trimmed}`);
      }
      bumpLibrary();
      success();
      router.back();
    } catch {
      toast.error('Couldn’t save the playlist. Try again.');
      setBusy(false);
    }
  };

  return (
    <SheetContainer mode="top" title={renaming ? 'Rename playlist' : 'New playlist'}>
      <View className="gap-2 px-5 pb-2 pt-2">
        <View className="flex-row items-end gap-4">
          {renaming ? null : (
            <Pressable
              onPress={() => setCoverSeed(newVinylSeed())}
              accessibilityRole="button"
              accessibilityLabel="Shuffle cover"
              className="active:opacity-70"
            >
              <Artwork uri={`${VINYL_PREFIX}${coverSeed}`} seed={coverSeed} size={88} radius={14} />
              <View className="absolute bottom-1.5 right-1.5 h-7 w-7 items-center justify-center rounded-full bg-black/55">
                <Shuffle size={14} color="#FFFFFF" />
              </View>
            </Pressable>
          )}
          <View className="flex-1 gap-2">
            <Text variant="label" nativeID="playlist-name-label">
              Playlist name
            </Text>
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              maxLength={80}
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
              placeholder="e.g. Morning drive"
              placeholderTextColor={colors.faint}
              accessibilityLabelledBy="playlist-name-label"
              selectionColor={colors.accent}
              className="h-12 rounded-md border border-glass-border bg-white/5 px-4 font-ui text-[16px] text-foreground"
            />
          </View>
        </View>
        {error ? <Text variant="caption" className="text-danger">{error}</Text> : null}
        <Button
          label={renaming ? 'Save name' : 'Create playlist'}
          onPress={() => void submit()}
          disabled={!trimmed || tooLong}
          loading={busy}
          className="mt-3"
        />
      </View>
    </SheetContainer>
  );
}
