import * as Network from 'expo-network';
import * as LegacyFS from 'expo-file-system/legacy';
import { probeDuration } from '@/services/audio/probeDuration';
import { getTrack, updateDownloadState } from '@/services/database/trackRepository';
import { parseCatalogId } from '@/services/catalog';
import { findAuthorizedSource } from '@/services/providers';
import { audioFileFor, deleteFileIfExists, verifyAudioFile } from '@/services/storage/fileStorage';
import { removeJob, upsertJob, useDownloadsStore } from '@/stores/downloadsStore';
import { bumpLibrary } from '@/stores/libraryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/uiStore';
import type { Track } from '@/types';

/**
 * Concurrent, resumable download queue.
 *
 * State lives in two places: Track.downloadStatus in SQLite (durable, what
 * the library shows) and downloadsStore (live progress). Resumable handles
 * are kept in memory only, so after an app restart interrupted downloads are
 * marked failed and can be retried; they restart from zero.
 */

interface ActiveHandle {
  resumable: LegacyFS.DownloadResumable;
  destUri: string;
  /** Set when the user paused/cancelled so the pending promise is not treated as failure. */
  intent: 'run' | 'pause' | 'cancel';
}

const pending: string[] = []; // trackIds waiting for a slot, FIFO
const active = new Map<string, ActiveHandle>();
const abortControllers = new Map<string, AbortController>();
/** Track ids currently holding a concurrency slot (resolving or actively downloading). */
const slotHolders = new Set<string>();

function acquireSlot(id: string): void {
  slotHolders.add(id);
}

/** Idempotent: safe to call from several code paths for the same job. */
function releaseSlot(id: string): void {
  if (slotHolders.delete(id)) pump();
}

const MIN_PROGRESS_STEP = 0.01;

function maxConcurrent(): number {
  return useSettingsStore.getState().maxConcurrentDownloads;
}

async function wifiAllowed(): Promise<boolean> {
  if (!useSettingsStore.getState().wifiOnlyDownloads) return true;
  try {
    const state = await Network.getNetworkStateAsync();
    return state.type === Network.NetworkStateType.WIFI || state.type === Network.NetworkStateType.ETHERNET;
  } catch {
    return true; // cannot tell: do not block the user
  }
}

/** Marks interrupted downloads from a previous run as failed. Call once at startup. */
export async function recoverInterruptedDownloads(): Promise<void> {
  const { listTracks } = await import('@/services/database/trackRepository');
  const stuck = await listTracks({ statuses: ['queued', 'downloading', 'paused'] });
  for (const t of stuck) {
    await updateDownloadState(t.id, { status: 'failed' });
    upsertJob(t.id, { status: 'failed', error: 'Interrupted when the app closed. Retry to start again.' });
  }
  if (stuck.length > 0) bumpLibrary();
}

/**
 * Adds a track to the queue. Returns false when it is already downloaded or
 * already queued (duplicate detection).
 */
export async function enqueueDownload(track: Track): Promise<boolean> {
  const existingJob = useDownloadsStore.getState().jobs[track.id];
  if (existingJob && existingJob.status !== 'failed') return false;

  const fresh = await getTrack(track.id);
  if (fresh?.downloadStatus === 'downloaded' && fresh.localFilePath && verifyAudioFile(fresh.localFilePath)) {
    return false;
  }

  upsertJob(track.id, { status: 'queued', progress: 0, error: null, bytesWritten: 0, totalBytes: 0 });
  await updateDownloadState(track.id, { status: 'queued' });
  bumpLibrary();
  pending.push(track.id);
  pump();
  return true;
}

export async function enqueueMany(tracks: readonly Track[]): Promise<{ added: number; skipped: number }> {
  let added = 0;
  for (const t of tracks) {
    if (await enqueueDownload(t)) added += 1;
  }
  return { added, skipped: tracks.length - added };
}

function pump(): void {
  while (slotHolders.size < maxConcurrent() && pending.length > 0) {
    const id = pending.shift();
    if (!id) break;
    acquireSlot(id);
    void runJob(id).finally(() => {
      // A paused job already released its slot; this is then a no-op.
      releaseSlot(id);
    });
  }
}

async function fail(trackId: string, message: string): Promise<void> {
  await updateDownloadState(trackId, { status: 'failed' });
  upsertJob(trackId, { status: 'failed', error: message });
  bumpLibrary();
}

async function runJob(trackId: string): Promise<void> {
  const track = await getTrack(trackId);
  if (!track) {
    removeJob(trackId);
    return;
  }

  if (!(await wifiAllowed())) {
    await fail(trackId, 'Waiting for Wi-Fi. Downloads are set to Wi-Fi only in Settings.');
    return;
  }

  const controller = new AbortController();
  abortControllers.set(trackId, controller);

  try {
    upsertJob(trackId, { status: 'resolving' });
    const catalog = parseCatalogId(track.externalId);
    let resolved: { url: string; extension: string; sizeBytes: number | null };
    if (catalog?.provider.getDownload) {
      // Tracks found through an online catalogue download from that same source,
      // and only if it explicitly allows it.
      const d = await catalog.provider.getDownload(catalog.id, controller.signal);
      resolved = d;
      upsertJob(trackId, {
        licenseLabel: d.license?.label ?? track.licenseLabel,
        providerName: catalog.provider.name,
        totalBytes: d.sizeBytes ?? 0,
      });
    } else if (catalog) {
      await fail(trackId, `${catalog.provider.name} doesn’t allow downloads. You can still stream this track.`);
      return;
    } else {
      const found = await findAuthorizedSource(
        { title: track.title, artist: track.artist, duration: track.duration },
        controller.signal,
      );
      if (found.status !== 'available') {
        await fail(trackId, found.reason);
        return;
      }
      resolved = await found.provider.resolveDownload(found.match, controller.signal);
      upsertJob(trackId, {
        licenseLabel: found.match.license.label,
        providerName: found.provider.name,
        totalBytes: resolved.sizeBytes ?? 0,
      });
    }

    const dest = audioFileFor(trackId, resolved.extension);
    deleteFileIfExists(dest.uri);

    let lastReported = 0;
    const resumable = LegacyFS.createDownloadResumable(resolved.url, dest.uri, {}, (p) => {
      const total = p.totalBytesExpectedToWrite > 0 ? p.totalBytesExpectedToWrite : resolved.sizeBytes ?? 0;
      const progress = total > 0 ? p.totalBytesWritten / total : 0;
      if (progress - lastReported >= MIN_PROGRESS_STEP || progress >= 1) {
        lastReported = progress;
        upsertJob(trackId, { progress, bytesWritten: p.totalBytesWritten, totalBytes: total });
      }
    });
    const handle: ActiveHandle = { resumable, destUri: dest.uri, intent: 'run' };
    active.set(trackId, handle);

    upsertJob(trackId, { status: 'downloading' });
    await updateDownloadState(trackId, { status: 'downloading' });
    bumpLibrary();

    const result = await resumable.downloadAsync();
    await finishDownload(trackId, handle, result?.status);
  } catch (e) {
    const handle = active.get(trackId);
    if (handle && handle.intent !== 'run') return; // user paused or cancelled
    const message = e instanceof Error ? e.message : 'The download failed.';
    deleteFileIfExists(active.get(trackId)?.destUri);
    active.delete(trackId);
    await fail(trackId, message);
  } finally {
    abortControllers.delete(trackId);
  }
}

async function finishDownload(trackId: string, handle: ActiveHandle, httpStatus: number | undefined): Promise<void> {
  if (handle.intent === 'pause' || handle.intent === 'cancel') return;
  active.delete(trackId);

  if (httpStatus === undefined || httpStatus < 200 || httpStatus >= 300) {
    deleteFileIfExists(handle.destUri);
    await fail(trackId, `The source responded with an error (${httpStatus ?? 'no response'}).`);
    return;
  }

  // Integrity: a real, decodable audio file of plausible size (not an HTML error page).
  if (!verifyAudioFile(handle.destUri)) {
    deleteFileIfExists(handle.destUri);
    await fail(trackId, 'The downloaded file was incomplete. Retry the download.');
    return;
  }
  const duration = await probeDuration(handle.destUri);
  if (duration <= 0) {
    deleteFileIfExists(handle.destUri);
    await fail(trackId, 'The downloaded file is not playable audio.');
    return;
  }

  await updateDownloadState(trackId, { status: 'downloaded', localFilePath: handle.destUri, duration });
  removeJob(trackId);
  bumpLibrary();
}

export async function pauseDownload(trackId: string): Promise<void> {
  const handle = active.get(trackId);
  if (!handle || handle.intent !== 'run') return;
  handle.intent = 'pause';
  try {
    await handle.resumable.pauseAsync();
  } catch {
    // Network task already finished; nothing to pause.
  }
  upsertJob(trackId, { status: 'paused' });
  await updateDownloadState(trackId, { status: 'paused' });
  bumpLibrary();
  releaseSlot(trackId);
}

export async function resumeDownload(trackId: string): Promise<void> {
  const handle = active.get(trackId);
  if (!handle || handle.intent !== 'pause') {
    // No in-memory handle (e.g. app restarted): start over.
    const track = await getTrack(trackId);
    if (track) await enqueueDownload(track);
    return;
  }
  handle.intent = 'run';
  acquireSlot(trackId);
  upsertJob(trackId, { status: 'downloading' });
  await updateDownloadState(trackId, { status: 'downloading' });
  bumpLibrary();
  void handle.resumable
    .resumeAsync()
    .then((result) => finishDownload(trackId, handle, result?.status))
    .catch(async (e: unknown) => {
      if (handle.intent !== 'run') return;
      deleteFileIfExists(handle.destUri);
      active.delete(trackId);
      await fail(trackId, e instanceof Error ? e.message : 'The download failed.');
    })
    .finally(() => releaseSlot(trackId));
}

export async function cancelDownload(trackId: string): Promise<void> {
  const idx = pending.indexOf(trackId);
  if (idx >= 0) pending.splice(idx, 1);
  abortControllers.get(trackId)?.abort();

  const handle = active.get(trackId);
  if (handle) {
    handle.intent = 'cancel';
    try {
      await handle.resumable.cancelAsync();
    } catch {
      // Already finished or cancelled.
    }
    deleteFileIfExists(handle.destUri);
    active.delete(trackId);
  }
  releaseSlot(trackId);
  removeJob(trackId);
  await updateDownloadState(trackId, { status: 'none' });
  bumpLibrary();
}

export async function retryDownload(trackId: string): Promise<void> {
  const track = await getTrack(trackId);
  if (!track) return;
  await enqueueDownload(track);
}

export async function retryAllFailed(): Promise<number> {
  const { jobs } = useDownloadsStore.getState();
  const failed = Object.values(jobs).filter((j) => j.status === 'failed');
  for (const j of failed) await retryDownload(j.trackId);
  return failed.length;
}

export async function pauseAll(): Promise<void> {
  for (const id of [...active.keys()]) await pauseDownload(id);
  // Anything still waiting stays queued; it will start when slots free up.
}

export async function resumeAll(): Promise<void> {
  const { jobs } = useDownloadsStore.getState();
  for (const j of Object.values(jobs)) if (j.status === 'paused') await resumeDownload(j.trackId);
}

export async function cancelAll(): Promise<void> {
  const { jobs } = useDownloadsStore.getState();
  for (const j of Object.values(jobs)) if (j.status !== 'failed') await cancelDownload(j.trackId);
  toast.info('Downloads cancelled');
}
