import { Directory, File, Paths } from 'expo-file-system';

/** All audio the app owns lives here, never in the cache directory. */
const AUDIO_DIR_NAME = 'audio';

export function getAudioDirectory(): Directory {
  return new Directory(Paths.document, AUDIO_DIR_NAME);
}

export function ensureAudioDirectory(): Directory {
  const dir = getAudioDirectory();
  dir.create({ intermediates: true, idempotent: true });
  return dir;
}

/** Destination file for a track id. `extension` has no leading dot. */
export function audioFileFor(trackId: string, extension: string): File {
  const ext = extension.replace(/^\./, '').toLowerCase() || 'audio';
  return new File(ensureAudioDirectory(), `${trackId}.${ext}`);
}

export function fileExists(uri: string): boolean {
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

export function deleteFileIfExists(uri: string | null | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone or not ours to delete; nothing to recover.
  }
}

/**
 * Basic integrity check: the file exists and is at least `minBytes` long.
 * Catches truncated downloads and HTML error pages saved as audio.
 */
export function verifyAudioFile(uri: string, minBytes = 16 * 1024): boolean {
  try {
    const file = new File(uri);
    return file.exists && (file.size ?? 0) >= minBytes;
  } catch {
    return false;
  }
}

export interface StorageInfo {
  /** Total device storage, bytes. */
  total: number;
  /** Free device storage, bytes. */
  available: number;
  /** Bytes used by audio files managed by this app. */
  usedByApp: number;
  fileCount: number;
}

export function getStorageInfo(): StorageInfo {
  const dir = getAudioDirectory();
  let usedByApp = 0;
  let fileCount = 0;
  if (dir.exists) {
    for (const entry of dir.list()) {
      if (entry instanceof File) {
        usedByApp += entry.size ?? 0;
        fileCount += 1;
      }
    }
  }
  return {
    total: Paths.totalDiskSpace,
    available: Paths.availableDiskSpace,
    usedByApp,
    fileCount,
  };
}

/** Absolute URIs of every audio file currently on disk. */
export function listAudioFiles(): File[] {
  const dir = getAudioDirectory();
  if (!dir.exists) return [];
  return dir.list().filter((e): e is File => e instanceof File);
}
