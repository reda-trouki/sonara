import { create } from 'zustand';

export type JobStatus = 'queued' | 'resolving' | 'downloading' | 'paused' | 'failed';

export interface DownloadJob {
  trackId: string;
  status: JobStatus;
  /** 0..1 */
  progress: number;
  bytesWritten: number;
  totalBytes: number;
  /** User-facing reason when status is 'failed'. */
  error: string | null;
  /** Licence label of the source being downloaded, once resolved. */
  licenseLabel: string | null;
  providerName: string | null;
}

interface DownloadsState {
  jobs: Record<string, DownloadJob>;
  /** Order jobs were added, for stable display. */
  order: string[];
}

export const useDownloadsStore = create<DownloadsState>(() => ({ jobs: {}, order: [] }));

const set = useDownloadsStore.setState;

export function upsertJob(trackId: string, patch: Partial<DownloadJob>): void {
  set((s) => {
    const existing = s.jobs[trackId];
    const defaults: DownloadJob = {
      trackId,
      status: 'queued',
      progress: 0,
      bytesWritten: 0,
      totalBytes: 0,
      error: null,
      licenseLabel: null,
      providerName: null,
    };
    const job: DownloadJob = { ...defaults, ...existing, ...patch };
    return {
      jobs: { ...s.jobs, [trackId]: job },
      order: existing ? s.order : [...s.order, trackId],
    };
  });
}

export function removeJob(trackId: string): void {
  set((s) => {
    if (!s.jobs[trackId]) return s;
    const { [trackId]: _removed, ...rest } = s.jobs;
    return { jobs: rest, order: s.order.filter((id) => id !== trackId) };
  });
}
