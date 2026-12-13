import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { Check, CheckCircle2, CircleHelp, CloudOff, Download, SearchCheck } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Artwork } from '@/components/music/Artwork';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { saveImportedCollection } from '@/features/imports/importCollection';
import { enqueueMany } from '@/services/downloads/downloadManager';
import { type Availability, findAuthorizedSource } from '@/services/providers';
import type { ImportedTrack } from '@/services/spotify/types';
import { useImportSession } from '@/stores/importSession';
import { toast } from '@/stores/uiStore';
import { useColors } from '@/theme';
import { formatDuration, pluralize } from '@/utils/format';

type Checked = Record<string, Availability | 'checking'>;

export default function ImportPreviewScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const collection = useImportSession((s) => s.collection);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(collection?.tracks.map((t) => t.spotifyId)));
  const [avail, setAvail] = useState<Checked>({});
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState<'save' | 'download' | null>(null);
  const abort = useRef<AbortController | null>(null);
  useEffect(() => () => abort.current?.abort(), []);

  const tracks = collection?.tracks ?? [];
  const chosen = useMemo(() => tracks.filter((t) => selected.has(t.spotifyId)), [tracks, selected]);
  const availableChosen = chosen.filter((t) => {
    const a = avail[t.spotifyId];
    return a && a !== 'checking' && a.status === 'available';
  });

  const toggle = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const allSelected = tracks.length > 0 && selected.size === tracks.length;

  const checkAvailability = async () => {
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setChecking(true);
    const todo = chosen.filter((t) => {
      const a = avail[t.spotifyId];
      return !a || a === 'checking' || a.status === 'error';
    });
    setAvail((p) => ({ ...p, ...Object.fromEntries(todo.map((t) => [t.spotifyId, 'checking' as const])) }));
    // Two lookups at a time keeps us polite to the provider.
    let i = 0;
    const worker = async () => {
      while (i < todo.length && !ctrl.signal.aborted) {
        const t = todo[i++];
        if (!t) break;
        try {
          const r = await findAuthorizedSource({ title: t.title, artist: t.artist, duration: t.duration }, ctrl.signal);
          setAvail((p) => ({ ...p, [t.spotifyId]: r }));
        } catch {
          if (ctrl.signal.aborted) return;
          setAvail((p) => ({ ...p, [t.spotifyId]: { status: 'error', reason: 'Lookup failed.' } }));
        }
      }
    };
    await Promise.all([worker(), worker()]);
    if (!ctrl.signal.aborted) setChecking(false);
  };

  const commit = async (mode: 'save' | 'download') => {
    if (!collection) return;
    setSaving(mode);
    try {
      const picks: ImportedTrack[] = mode === 'download' ? availableChosen : chosen;
      const result = await saveImportedCollection(collection, mode === 'download' ? chosen : picks);
      if (mode === 'download') {
        const toDownload = availableChosen
          .map((t) => result.tracks.get(t.spotifyId))
          .filter((t): t is NonNullable<typeof t> => !!t);
        const { added } = await enqueueMany(toDownload);
        toast.success(added > 0 ? `Saved ${pluralize(chosen.length, 'song')}, downloading ${added}` : 'Saved to your library');
        router.dismissTo('/downloads');
      } else {
        toast.success(`Saved ${pluralize(chosen.length, 'song')} to your library`);
        router.dismissTo(result.playlistId ? `/playlist/${result.playlistId}` : '/library');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t save this import.');
    } finally {
      setSaving(null);
    }
  };

  if (!collection) {
    return (
      <Screen>
        <ScreenHeader />
        <EmptyState icon={CircleHelp} title="Nothing to preview" description="Paste a Spotify link to start an import." actionLabel="Paste a link" onAction={() => router.back()} />
      </Screen>
    );
  }

  const status = (id: string) => {
    const a = avail[id];
    if (!a) return null;
    if (a === 'checking') return { text: 'Checking…', color: colors.muted, Icon: SearchCheck };
    if (a.status === 'available') return { text: a.match.license.label, color: colors.success, Icon: CheckCircle2 };
    if (a.status === 'unavailable') return { text: 'No download source', color: colors.faint, Icon: CloudOff };
    return { text: a.reason, color: colors.danger, Icon: CircleHelp };
  };

  return (
    <Screen>
      <ScreenHeader title="Review import" />
      <View className="flex-row items-center gap-3 px-5 pb-3">
        <Artwork uri={collection.artworkUri} seed={collection.spotifyId} size={56} radius={8} />
        <View className="flex-1">
          <Text variant="heading" numberOfLines={1}>{collection.name}</Text>
          <Text variant="label" numberOfLines={1}>
            {pluralize(tracks.length, 'song')}
            {collection.skipped > 0 ? ` · ${collection.skipped} skipped` : ''}
          </Text>
        </View>
        <Pressable
          onPress={() => setSelected(allSelected ? new Set() : new Set(tracks.map((t) => t.spotifyId)))}
          accessibilityRole="button"
          accessibilityLabel={allSelected ? 'Deselect all songs' : 'Select all songs'}
          className="min-h-11 justify-center px-1 active:opacity-60"
        >
          <Text variant="label" className="text-accent-soft">{allSelected ? 'Deselect all' : 'Select all'}</Text>
        </Pressable>
      </View>

      <FlashList
        data={tracks}
        extraData={{ selected, avail }}
        keyExtractor={(t) => t.spotifyId}
        contentContainerStyle={{ paddingBottom: 200 }}
        renderItem={({ item }) => {
          const on = selected.has(item.spotifyId);
          const s = status(item.spotifyId);
          return (
            <Pressable
              onPress={() => toggle(item.spotifyId)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${item.title} by ${item.artist}`}
              className="h-16 flex-row items-center gap-3 px-5 active:bg-surface"
            >
              <View className={`h-6 w-6 items-center justify-center rounded-full border ${on ? 'border-accent bg-accent' : 'border-border'}`}>
                {on ? <Check size={14} color={colors.accentInk} strokeWidth={3} /> : null}
              </View>
              <Artwork uri={item.artworkUri} seed={item.album ?? item.title} size={44} radius={8} />
              <View className="flex-1">
                <Text variant="body" weight="medium" numberOfLines={1}>{item.title}</Text>
                <Text variant="label" numberOfLines={1}>{item.artist}</Text>
                {s ? (
                  <View className="mt-0.5 flex-row items-center gap-1">
                    <s.Icon size={11} color={s.color} />
                    <Text variant="caption" numberOfLines={1} style={{ color: s.color }}>{s.text}</Text>
                  </View>
                ) : null}
              </View>
              <Text variant="caption" className="tabular-nums">{formatDuration(item.duration)}</Text>
            </Pressable>
          );
        }}
      />

      <View
        className="absolute inset-x-0 bottom-0 gap-2.5 border-t border-border bg-background px-5 pt-3"
        style={{ paddingBottom: insets.bottom + 12 }}
      >
        <Text variant="caption" className="text-center">
          Saving adds titles and artists only. Audio is downloaded only from sources that allow it.
        </Text>
        <View className="flex-row gap-3">
          <Button label="Find sources" icon={SearchCheck} variant="secondary" loading={checking} disabled={chosen.length === 0} onPress={() => void checkAvailability()} className="flex-1" />
          <Button label="Save" variant="secondary" loading={saving === 'save'} disabled={chosen.length === 0 || !!saving} onPress={() => void commit('save')} className="flex-1" />
        </View>
        <Button
          label={availableChosen.length > 0 ? `Save and download ${availableChosen.length}` : 'Save and download'}
          icon={Download}
          loading={saving === 'download'}
          disabled={availableChosen.length === 0 || !!saving}
          onPress={() => void commit('download')}
        />
      </View>
    </Screen>
  );
}
