import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { listExternalIds, saveTrack } from '@/services/database/trackRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { parseFileName } from './importLocalFiles';

/**
 * Music already on the phone, shown in the library with no copying or
 * uploading: tracks point at the original file. Android only; iOS does not
 * let apps list the Music library, so iOS keeps the file picker.
 */
export const deviceMusicSupported = Platform.OS === 'android';

const MIN_SECONDS = 30; // skips ringtones, notification sounds and clips
const SYSTEM_FOLDERS = /\/(ringtones|notifications|alarms|recordings|call_rec|voice ?recorder)\//i;
const PAGE = 300;

export interface DeviceScanResult {
  added: number;
  scanned: number;
}

export type DeviceScanFailure = 'denied' | 'unsupported' | 'error';

export class DeviceScanError extends Error {
  constructor(
    message: string,
    readonly reason: DeviceScanFailure,
  ) {
    super(message);
    this.name = 'DeviceScanError';
  }
}

async function ensurePermission(prompt: boolean): Promise<void> {
  try {
    const current = await MediaLibrary.getPermissionsAsync(false, ['audio']);
    if (current.granted) return;
    if (!prompt) throw new DeviceScanError('Permission not granted.', 'denied');
    const asked = await MediaLibrary.requestPermissionsAsync(false, ['audio']);
    if (!asked.granted) throw new DeviceScanError('Allow access to music and audio to show the music on this phone.', 'denied');
  } catch (e) {
    if (e instanceof DeviceScanError) throw e;
    // Expo Go on Android cannot grant media-library access at all.
    throw new DeviceScanError(
      'This build can’t read the phone’s music library. Use a development build, or choose files instead.',
      'unsupported',
    );
  }
}

/** Adds every new audio file on the phone to the library, pointing at the original file. */
export async function scanDeviceMusic(options: { prompt: boolean }): Promise<DeviceScanResult> {
  if (!deviceMusicSupported) throw new DeviceScanError('Not available on this platform.', 'unsupported');
  await ensurePermission(options.prompt);

  const known = await listExternalIds('device:');
  const hidden = new Set(useSettingsStore.getState().hiddenDeviceIds);
  let added = 0;
  let scanned = 0;
  let after: string | undefined;

  try {
    for (;;) {
      const page = await MediaLibrary.getAssetsAsync({
        mediaType: ['audio'],
        first: PAGE,
        after,
        sortBy: [['creationTime', false]],
      });
      for (const asset of page.assets) {
        scanned += 1;
        const externalId = `device:${asset.id}`;
        if (known.has(externalId) || hidden.has(externalId)) continue;
        if (asset.duration < MIN_SECONDS || SYSTEM_FOLDERS.test(asset.uri)) continue;
        const { title, artist } = parseFileName(asset.filename);
        await saveTrack({
          title,
          artist,
          duration: asset.duration,
          source: 'device',
          downloadStatus: 'downloaded',
          localFilePath: asset.uri,
          externalId,
        });
        added += 1;
      }
      if (!page.hasNextPage) break;
      after = page.endCursor;
    }
  } catch (e) {
    if (e instanceof DeviceScanError) throw e;
    throw new DeviceScanError('Couldn’t read the music on this phone.', 'error');
  } finally {
    if (added > 0) bumpLibrary();
  }
  return { added, scanned };
}

/**
 * Runs at launch. First time it asks for permission; afterwards it quietly
 * picks up new files. Never nags: a refusal switches the feature off until the
 * user turns it back on in Settings.
 */
export async function syncDeviceMusic(): Promise<number> {
  if (!deviceMusicSupported) return 0;
  const { deviceMusic, setDeviceMusic } = useSettingsStore.getState();
  if (deviceMusic === 'off') return 0;
  try {
    const { added } = await scanDeviceMusic({ prompt: deviceMusic === 'ask' });
    if (deviceMusic === 'ask') setDeviceMusic('on');
    return added;
  } catch {
    setDeviceMusic('off');
    return 0;
  }
}
