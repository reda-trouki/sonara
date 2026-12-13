import { GlassView } from '@/components/glass/GlassView';
import { router } from 'expo-router';
import { AlertCircle, DownloadCloud, FileAudio, Pause, Play, RotateCw, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { Artwork } from '@/components/music/Artwork';
import { TrackRow } from '@/components/music/TrackRow';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Text } from '@/components/ui/Text';
import { importLocalFiles } from '@/features/library/importLocalFiles';
import { playFromList } from '@/features/playback/actions';
import { useTabContentInset } from '@/hooks/useContentInset';
import { useLibraryQuery } from '@/hooks/useLibraryQuery';
import {
  cancelAll,
  cancelDownload,
  pauseAll,
  pauseDownload,
  resumeAll,
  resumeDownload,
  retryAllFailed,
  retryDownload,
} from '@/services/downloads/downloadManager';
import { getStorageInfo } from '@/services/storage/fileStorage';
import { getTracksByIds, listTracks } from '@/services/database/trackRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { type DownloadJob, useDownloadsStore } from '@/stores/downloadsStore';
import { toast } from '@/stores/uiStore';
import type { Track } from '@/types';
import { formatBytes, pluralize } from '@/utils/format';

function StorageBar({ version }: { version: unknown }) {
  const info = useMemo(() => {
    void version;
    return getStorageInfo();
  }, [version]);
  const pct = info.total > 0 ? Math.max(info.usedByApp / info.total, info.usedByApp > 0 ? 0.01 : 0) : 0;
  return (
    <GlassView blur={false} radius={16} className="mx-5 p-4" accessibilityRole="summary">
      <View className="flex-row items-baseline justify-between">
        <Text variant="heading">{formatBytes(info.usedByApp)}</Text>
        <Text variant="label">{pluralize(info.fileCount, 'file')} on this device</Text>
      </View>
      <View
        className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
        accessibilityRole="progressbar"
        accessibilityLabel="Storage used by Sonara"
      >
        <View className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, pct * 100)}%` }} />
      </View>
      <Text variant="caption" className="mt-2">
        {formatBytes(info.available)} free of {formatBytes(info.total)}
      </Text>
    </GlassView>
  );
}

const STATUS_LABEL: Record<DownloadJob['status'], string> = {
  queued: 'Waiting',
  resolving: 'Finding an authorized source…',
  downloading: 'Downloading',
  paused: 'Paused',
  failed: 'Failed',
};

function JobRow({ job, track }: { job: DownloadJob; track: Track | undefined }) {
  const active = job.status === 'downloading' || job.status === 'resolving';
  const detail =
    job.status === 'failed'
      ? (job.error ?? 'Download failed.')
      : job.status === 'downloading' && job.totalBytes > 0
        ? `${formatBytes(job.bytesWritten)} of ${formatBytes(job.totalBytes)}`
        : STATUS_LABEL[job.status];

  return (
    <View className="px-5 py-3">
      <View className="flex-row items-center gap-3">
        <Artwork uri={track?.artworkUri ?? null} seed={track?.album ?? track?.title ?? job.trackId} size={48} radius={8} />
        <View className="flex-1">
          <Text variant="body" weight="medium" numberOfLines={1}>{track?.title ?? 'Track'}</Text>
          <Text
            variant="label"
            numberOfLines={2}
            className={job.status === 'failed' ? 'text-danger' : undefined}
          >
            {detail}
          </Text>
        </View>
        {job.status === 'failed' ? (
          <IconButton icon={RotateCw} label="Retry download" onPress={() => void retryDownload(job.trackId)} />
        ) : active ? (
          <IconButton icon={Pause} label="Pause download" onPress={() => void pauseDownload(job.trackId)} />
        ) : job.status === 'paused' ? (
          <IconButton icon={Play} label="Resume download" onPress={() => void resumeDownload(job.trackId)} />
        ) : null}
        <IconButton icon={X} tone="muted" label="Cancel download" onPress={() => void cancelDownload(job.trackId)} />
      </View>
      {job.status === 'downloading' ? (
        <View
          className="mt-2.5 h-1 overflow-hidden rounded-full bg-elevated"
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(job.progress * 100) }}
        >
          <View className="h-full rounded-full bg-accent" style={{ width: `${Math.round(job.progress * 100)}%` }} />
        </View>
      ) : null}
      {job.licenseLabel ? (
        <Text variant="caption" className="mt-1.5">
          {job.providerName ? `${job.providerName} · ` : ''}{job.licenseLabel}
        </Text>
      ) : null}
    </View>
  );
}

export default function DownloadsScreen() {
  const inset = useTabContentInset();
  const jobs = useDownloadsStore((s) => s.jobs);
  const order = useDownloadsStore((s) => s.order);
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null);

  const jobIds = useMemo(() => order.filter((id) => jobs[id]), [order, jobs]);
  const jobKey = jobIds.join(',');
  const downloaded = useLibraryQuery(() => listTracks({ statuses: ['downloaded'], sort: 'recent' }), []);
  const jobTracks = useLibraryQuery(() => getTracksByIds(jobIds), [jobKey]);
  const trackMap = useMemo(() => new Map((jobTracks.data ?? []).map((t) => [t.id, t])), [jobTracks.data]);

  const list = jobIds.map((id) => jobs[id]).filter((j): j is DownloadJob => !!j);
  const hasFailed = list.some((j) => j.status === 'failed');
  const hasPaused = list.some((j) => j.status === 'paused');
  const hasRunning = list.some((j) => j.status !== 'paused' && j.status !== 'failed');
  const tracks = (downloaded.data ?? []).filter((t) => t.source !== 'device');

  const onImport = useCallback(async () => {
    try {
      setImporting({ done: 0, total: 0 });
      const s = await importLocalFiles((done, total) => setImporting({ done, total }));
      if (s.cancelled) return;
      bumpLibrary();
      if (s.imported.length > 0) toast.success(`Added ${pluralize(s.imported.length, 'song')}`);
      else if (s.duplicates > 0) toast.info('Those songs are already in your library');
      if (s.failed.length > 0) {
        Alert.alert(
          `${pluralize(s.failed.length, 'file')} couldn’t be added`,
          s.failed.map((f) => `${f.name}: ${f.reason}`).join('\n'),
        );
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Couldn’t import those files.');
    } finally {
      setImporting(null);
    }
  }, []);

  const confirmCancelAll = () =>
    Alert.alert('Cancel all downloads?', 'Queued and in-progress downloads will be removed.', [
      { text: 'Keep downloading', style: 'cancel' },
      { text: 'Cancel all', style: 'destructive', onPress: () => void cancelAll() },
    ]);

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ paddingBottom: inset }}>
        <View className="px-5 pb-4 pt-3">
          <Text variant="display">Downloads</Text>
        </View>
        <StorageBar version={`${tracks.length}:${jobKey}:${list.length}`} />
        <View className="mx-5 mt-4">
          <Button
            label={importing ? `Importing ${importing.done + 1} of ${importing.total || '…'}` : 'Choose audio files'}
            icon={FileAudio}
            variant="secondary"
            loading={!!importing}
            onPress={() => void onImport()}
          />
        </View>

        {list.length > 0 ? (
          <>
            <SectionHeader title={`In progress · ${list.length}`} />
            <View className="flex-row flex-wrap gap-2 px-5 pb-2">
              {hasRunning ? <Button label="Pause all" variant="secondary" className="h-10" onPress={() => void pauseAll()} /> : null}
              {hasPaused ? <Button label="Resume all" variant="secondary" className="h-10" onPress={() => void resumeAll()} /> : null}
              {hasFailed ? <Button label="Retry failed" variant="secondary" className="h-10" onPress={() => void retryAllFailed()} /> : null}
              <Button label="Cancel all" variant="danger" className="h-10" onPress={confirmCancelAll} />
            </View>
            {list.map((job) => (
              <JobRow key={job.trackId} job={job} track={trackMap.get(job.trackId)} />
            ))}
          </>
        ) : null}

        <SectionHeader title={`On this device · ${tracks.length}`} />
        {tracks.length === 0 ? (
          list.length > 0 ? null : (
            <EmptyState
              icon={DownloadCloud}
              title="Nothing saved for offline yet"
              description="Import your own audio files, or download tracks from a source that permits it."
              actionLabel="Find music"
              onAction={() => router.push({ pathname: '/search', params: { mode: 'online' } })}
            />
          )
        ) : (
          tracks.map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              onPress={(tr) => void playFromList(tracks, tr)}
              onMore={(tr) => router.push({ pathname: '/sheets/track-actions', params: { trackId: tr.id } })}
            />
          ))
        )}
        {downloaded.error ? (
          <EmptyState icon={AlertCircle} tone="error" title="Couldn’t load downloads" description={downloaded.error} actionLabel="Try again" onAction={downloaded.refetch} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}
