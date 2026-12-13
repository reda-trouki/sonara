import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { probeDuration } from '@/services/audio/probeDuration';
import { saveTrack } from '@/services/database/trackRepository';
import { audioFileFor, deleteFileIfExists, verifyAudioFile } from '@/services/storage/fileStorage';
import type { Track } from '@/types';
import { createId } from '@/utils/format';

export interface ImportSummary {
  imported: Track[];
  /** Already in the library (matched by title + artist + album). */
  duplicates: number;
  failed: { name: string; reason: string }[];
  cancelled: boolean;
}

interface ParsedName {
  title: string;
  artist: string;
}

/**
 * Embedded ID3/MP4 tags and cover art are NOT read (no tag parser is
 * bundled). Metadata comes from the file name: "Artist - Title.ext".
 */
export function parseFileName(fileName: string): ParsedName {
  const base = fileName
    .replace(/\.[^./\\]+$/, '')
    .replace(/_/g, ' ')
    .replace(/^\s*\d{1,3}\s*[-._)]\s*/, '') // leading track number
    .trim();
  const match = base.match(/^(.+?)\s+-\s+(.+)$/);
  if (match?.[1] && match[2]) return { artist: match[1].trim(), title: match[2].trim() };
  return { artist: 'Unknown Artist', title: base || 'Untitled' };
}

function extensionOf(name: string, mimeType?: string): string {
  const fromName = name.match(/\.([A-Za-z0-9]{2,5})$/)?.[1];
  if (fromName) return fromName.toLowerCase();
  if (mimeType === 'audio/mpeg') return 'mp3';
  if (mimeType === 'audio/mp4' || mimeType === 'audio/x-m4a') return 'm4a';
  if (mimeType === 'audio/wav' || mimeType === 'audio/x-wav') return 'wav';
  return 'mp3';
}

/** Opens the system picker and copies chosen audio into app storage. */
export async function importLocalFiles(
  onProgress?: (done: number, total: number) => void,
): Promise<ImportSummary> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['audio/*'],
    multiple: true,
    copyToCacheDirectory: true,
  });

  const summary: ImportSummary = { imported: [], duplicates: 0, failed: [], cancelled: false };
  if (result.canceled) {
    summary.cancelled = true;
    return summary;
  }

  const assets = result.assets;
  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    if (!asset) continue;
    onProgress?.(i, assets.length);

    const id = createId('trk');
    const dest = audioFileFor(id, extensionOf(asset.name, asset.mimeType));
    try {
      new File(asset.uri).copy(dest);
      if (!verifyAudioFile(dest.uri, 1024)) throw new Error('The copied file is empty or unreadable.');

      const { title, artist } = parseFileName(asset.name);
      const duration = await probeDuration(dest.uri);
      if (duration <= 0) throw new Error('This file could not be decoded as audio.');

      const track = await saveTrack({
        id,
        title,
        artist,
        album: null,
        duration,
        localFilePath: dest.uri,
        source: 'local-import',
        downloadStatus: 'downloaded',
      });

      if (track.id !== id) {
        // saveTrack matched an existing track; discard our redundant copy.
        deleteFileIfExists(dest.uri);
        summary.duplicates += 1;
      } else {
        summary.imported.push(track);
      }
    } catch (e) {
      deleteFileIfExists(dest.uri);
      summary.failed.push({
        name: asset.name,
        reason: e instanceof Error ? e.message : 'Unknown error',
      });
    } finally {
      // The picker's cache copy is no longer needed.
      deleteFileIfExists(asset.uri);
    }
  }
  onProgress?.(assets.length, assets.length);
  return summary;
}
