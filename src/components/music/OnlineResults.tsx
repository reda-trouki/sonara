import { Cloud, Download, SearchX, WifiOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Network from 'expo-network';
import { saveCatalogTrack } from '@/features/catalog/saveCatalogTrack';
import { cleanVideoTitle, isYouTubeLink, lookupYouTubeTitle } from '@/features/catalog/youtubeLink';
import { playFromList } from '@/features/playback/actions';
import { type CatalogSearchResult, type CatalogTrack, searchCatalog } from '@/services/catalog';
import { enqueueDownload } from '@/services/downloads/downloadManager';
import { toast } from '@/stores/uiStore';
import { useColors } from '@/theme';
import { formatDuration } from '@/utils/format';
import { EmptyState } from '../ui/EmptyState';
import { IconButton } from '../ui/IconButton';
import { TrackListSkeleton } from '../ui/Skeleton';
import { Text } from '../ui/Text';
import { Artwork } from './Artwork';

interface Props {
  query: string;
  /** Lets a pasted YouTube link replace the query with the song's title. */
  onQueryChange: (q: string) => void;
}

const MIN_CHARS = 2;

function ResultRow({ item }: { item: CatalogTrack }) {
  const colors = useColors();
  const [busy, setBusy] = useState(false);

  const play = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const track = await saveCatalogTrack(item);
      await playFromList([track], track);
    } catch {
      toast.error('Couldn’t start this track.');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      const track = await saveCatalogTrack(item);
      const added = await enqueueDownload(track);
      toast.info(added ? 'Added to downloads' : 'Already downloaded or queued');
    } catch {
      toast.error('Couldn’t start this download.');
    }
  };

  return (
    <Pressable
      onPress={() => void play()}
      accessibilityRole="button"
      accessibilityLabel={`Stream ${item.title} by ${item.artist}`}
      className="h-[68px] flex-row items-center gap-3 px-5 active:bg-surface"
    >
      <Artwork uri={item.artworkUrl} seed={item.providerTrackId} size={48} radius={8} />
      <View className="flex-1">
        <Text variant="body" weight="medium" numberOfLines={1}>{item.title}</Text>
        <Text variant="label" numberOfLines={1}>{item.artist}</Text>
        <View className="mt-0.5 flex-row items-center gap-1.5">
          <Cloud size={11} color={colors.faint} />
          <Text variant="caption" numberOfLines={1} className="shrink">
            {providerName(item)} · {item.license?.label ?? (item.canDownload ? 'Download allowed' : 'Stream only')}
          </Text>
        </View>
      </View>
      {item.duration > 0 ? (
        <Text variant="caption" className="tabular-nums">{formatDuration(item.duration)}</Text>
      ) : null}
      {item.canDownload ? (
        <IconButton icon={Download} tone="muted" label={`Download ${item.title}`} onPress={() => void download()} />
      ) : null}
    </Pressable>
  );
}

const providerName = (t: CatalogTrack) =>
  t.provider === 'internet-archive' ? 'Internet Archive' : t.provider === 'jamendo' ? 'Jamendo' : t.provider === 'audius' ? 'Audius' : t.provider === 'spotify-downloader' ? 'spotify-downloader' : 'youtube';

/** Search across the online catalogues (stream, and download where permitted). */
export function OnlineResults({ query, onQueryChange }: Props) {
  const [result, setResult] = useState<CatalogSearchResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [offline, setOffline] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const ytTitle = useRef<string | null>(null);

  const trimmed = query.trim();

  useEffect(() => {
    // Keep the YouTube note while the query is the title we substituted for the link.
    if (trimmed !== ytTitle.current) setNote(null);
    if (isYouTubeLink(trimmed)) {
      const ctrl = new AbortController();
      setLoading(true);
      void lookupYouTubeTitle(trimmed, ctrl.signal)
        .then((title) => {
          if (ctrl.signal.aborted) return;
          if (title) {
            ytTitle.current = title.trim();
            setNote(`YouTube audio can’t be saved or converted here. Showing legal sources for “${cleanVideoTitle(title)}”.`);
            onQueryChange(title);
          } else {
            setLoading(false);
            setNote('Couldn’t read that YouTube link. Try searching by song name.');
          }
        })
        .catch(() => {
          if (!ctrl.signal.aborted) {
            setLoading(false);
            setNote('Couldn’t read that YouTube link. Try searching by song name.');
          }
        });
      return () => ctrl.abort();
    }

    if (trimmed.length < MIN_CHARS) {
      setResult(null);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const net = await Network.getNetworkStateAsync();
        const isOffline = net.isConnected === false || net.isInternetReachable === false;
        setOffline(isOffline);
        if (isOffline) {
          setResult(null);
          return;
        }
        const r = await searchCatalog(trimmed, ctrl.signal);
        if (!ctrl.signal.aborted) setResult(r);
      } catch {
        // aborted by a newer query
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [trimmed, onQueryChange]);

  if (offline) {
    return (
      <EmptyState
        icon={WifiOff}
        title="You’re offline"
        description="Online search needs a connection. Your downloaded music still plays from Library."
      />
    );
  }

  return (
    <View>
      {note ? (
        <Text variant="label" className="mx-5 mt-4 rounded-md border border-glass-border bg-white/5 p-3.5 text-foreground" accessibilityLiveRegion="polite">
          {note}
        </Text>
      ) : null}

      {trimmed.length < MIN_CHARS && !note ? (
        <EmptyState
          icon={Cloud}
          title="Find music online"
          description="Search Audius, Jamendo and the Internet Archive. Paste a YouTube link to find the same song on these sources."
        />
      ) : null}

      {loading ? <TrackListSkeleton rows={5} /> : null}

      {!loading && result ? (
        <>
          {result.tracks.map((t) => (
            <ResultRow key={`${t.provider}:${t.providerTrackId}`} item={t} />
          ))}
          {result.tracks.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title={`No results for “${trimmed}”`}
              description="Try another spelling or fewer words."
            />
          ) : null}
          {result.problems.length > 0 ? (
            <View className="gap-1.5 px-5 pb-2 pt-4">
              {result.problems.map((p) => (
                <Text key={p.provider} variant="caption">
                  {p.provider}: {p.message}
                </Text>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}
