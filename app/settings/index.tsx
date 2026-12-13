import Constants, { ExecutionEnvironment } from 'expo-constants';
import { Minus, Plus } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconButton } from '@/components/ui/IconButton';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { Text } from '@/components/ui/Text';
import { catalogProviders } from '@/services/catalog';
import { DeviceScanError, deviceMusicSupported, scanDeviceMusic } from '@/features/library/deviceMusic';
import { removeDownload } from '@/features/library/actions';
import { applyPlaybackRate, stop } from '@/services/audio/playbackService';
import { clearHistory } from '@/services/database/libraryRepository';
import { removeMockLibrary, seedMockLibrary } from '@/services/database/seedMock';
import { listTracks } from '@/services/database/trackRepository';
import { cancelAll } from '@/services/downloads/downloadManager';
import { deleteFileIfExists, getStorageInfo, listAudioFiles } from '@/services/storage/fileStorage';
import { bumpLibrary } from '@/stores/libraryStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { toast } from '@/stores/uiStore';
import { glassStyle, useColors } from '@/theme';
import type { ThemePreference } from '@/types';
import { formatBytes } from '@/utils/format';

const THEMES: { key: ThemePreference; label: string }[] = [
  { key: 'system', label: 'System' },
  { key: 'dark', label: 'Dark' },
  { key: 'light', label: 'Light' },
];
const RATES = [0.75, 1, 1.25, 1.5, 2];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <View className="min-h-14 flex-row items-center gap-3 px-5 py-2">
      <View className="flex-1">
        <Text variant="body">{title}</Text>
        {hint ? <Text variant="caption">{hint}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      className="h-9 min-w-12 items-center justify-center rounded-full px-3"
      style={selected ? { backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.accent } : glassStyle(colors)}
    >
      <Text variant="label" weight="semibold" style={{ color: selected ? colors.accentInk : colors.muted }}>{label}</Text>
    </Pressable>
  );
}

function ActionText({ label, onPress, destructive }: { label: string; onPress: () => void; destructive?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} className="min-h-12 justify-center px-5 active:bg-surface">
      <Text variant="body" className={destructive ? 'text-danger' : undefined}>{label}</Text>
    </Pressable>
  );
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const s = useSettingsStore();
  const [storage, setStorage] = useState(() => getStorageInfo());
  const refresh = () => setStorage(getStorageInfo());

  const scan = async () => {
    try {
      toast.info('Looking for music on this phone…');
      const { added } = await scanDeviceMusic({ prompt: true });
      s.setDeviceMusic('on');
      toast.success(added > 0 ? `Added ${added} ${added === 1 ? 'song' : 'songs'}` : 'No new music found');
    } catch (e) {
      s.setDeviceMusic('off');
      toast.error(e instanceof DeviceScanError ? e.message : 'Couldn’t scan this phone.');
    }
  };

  const clearDownloads = () =>
    Alert.alert('Remove all downloads?', 'Audio files are deleted from this device. Your library entries stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove downloads',
        style: 'destructive',
        onPress: async () => {
          await cancelAll();
          const tracks = await listTracks({ statuses: ['downloaded'] });
          for (const t of tracks) if (t.source !== 'device') await removeDownload(t);
          refresh();
          toast.success('Downloads removed');
        },
      },
    ]);

  const cleanOrphans = async () => {
    const tracks = await listTracks({});
    const known = new Set(tracks.map((t) => t.localFilePath).filter(Boolean));
    let removed = 0;
    for (const f of listAudioFiles()) {
      if (!known.has(f.uri)) {
        deleteFileIfExists(f.uri);
        removed += 1;
      }
    }
    refresh();
    toast.info(removed ? `Removed ${removed} unused ${removed === 1 ? 'file' : 'files'}` : 'No unused files found');
  };

  return (
    <Screen>
      <ScreenHeader title="Settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <SectionHeader title="Appearance" />
        <View className="flex-row gap-2 px-5">
          {THEMES.map((t) => (
            <Chip key={t.key} label={t.label} selected={s.theme === t.key} onPress={() => s.setTheme(t.key)} />
          ))}
        </View>

        <SectionHeader title="Playback" />
        <Row title="Playback speed">
          <View className="flex-row gap-1.5">
            {RATES.map((r) => (
              <Chip
                key={r}
                label={`${r}×`}
                selected={s.playbackRate === r}
                onPress={() => {
                  s.setPlaybackRate(r);
                  applyPlaybackRate(r);
                }}
              />
            ))}
          </View>
        </Row>
        <Row title="Resume last queue" hint="Restores your queue, paused, when the app opens.">
          <Switch value={s.restoreQueueOnLaunch} onValueChange={s.setRestoreQueueOnLaunch} trackColor={{ true: colors.accent }} accessibilityLabel="Resume last queue" />
        </Row>
        <Row title="Haptic feedback">
          <Switch value={s.haptics} onValueChange={s.setHaptics} trackColor={{ true: colors.accent }} accessibilityLabel="Haptic feedback" />
        </Row>

        <SectionHeader title="Downloads" />
        <Row title="Simultaneous downloads">
          <View className="flex-row items-center">
            <IconButton icon={Minus} label="Fewer simultaneous downloads" disabled={s.maxConcurrentDownloads <= 1} onPress={() => s.setMaxConcurrentDownloads(s.maxConcurrentDownloads - 1)} />
            <Text variant="heading" className="w-6 text-center tabular-nums">{s.maxConcurrentDownloads}</Text>
            <IconButton icon={Plus} label="More simultaneous downloads" disabled={s.maxConcurrentDownloads >= 4} onPress={() => s.setMaxConcurrentDownloads(s.maxConcurrentDownloads + 1)} />
          </View>
        </Row>
        <Row title="Wi-Fi only" hint="Don’t download on mobile data.">
          <Switch value={s.wifiOnlyDownloads} onValueChange={s.setWifiOnlyDownloads} trackColor={{ true: colors.accent }} accessibilityLabel="Download on Wi-Fi only" />
        </Row>

        <SectionHeader title="Music on this phone" />
        {deviceMusicSupported ? (
          <>
            <Row title="Show music from this phone" hint="Lists your audio files in the library without copying them.">
              <Switch
                value={s.deviceMusic === 'on'}
                onValueChange={(on) => {
                  s.setDeviceMusic(on ? 'on' : 'off');
                  if (on) void scan();
                }}
                trackColor={{ true: colors.accent }}
                accessibilityLabel="Show music from this phone"
              />
            </Row>
            <ActionText label="Scan for new music" onPress={() => void scan()} />
          </>
        ) : (
          <View className="px-5">
            <Text variant="label">
              iOS doesn’t let apps list the Music library. Use “Import audio files” in Downloads to add songs from Files.
            </Text>
          </View>
        )}

        <SectionHeader title="Online sources" />
        {catalogProviders.map((p) => (
          <Row key={p.id} title={p.name} hint={p.isConfigured() ? p.terms : (p.setupHint ?? 'Not set up')}>
            <Text variant="label" className={p.isConfigured() ? 'text-success' : undefined}>
              {p.isConfigured() ? 'On' : 'Not set up'}
            </Text>
          </Row>
        ))}

        <SectionHeader title="Storage" />
        <Row title="Used by Sonara" hint={`${storage.fileCount} files · ${formatBytes(storage.available)} free`}>
          <Text variant="body" className="tabular-nums">{formatBytes(storage.usedByApp)}</Text>
        </Row>
        <ActionText label="Remove unused files" onPress={() => void cleanOrphans()} />
        <ActionText label="Remove all downloads" destructive onPress={clearDownloads} />
        <ActionText
          label="Clear listening history"
          destructive
          onPress={() =>
            Alert.alert('Clear listening history?', 'This can’t be undone.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: async () => { await clearHistory(); bumpLibrary(); toast.success('History cleared'); } },
            ])
          }
        />

        {__DEV__ ? (
          <>
            <SectionHeader title="Developer" />
            <ActionText
              label="Add sample library (not playable)"
              onPress={async () => {
                const n = await seedMockLibrary();
                bumpLibrary();
                toast.info(`Added ${n} sample tracks`);
              }}
            />
            <ActionText
              label="Remove sample library"
              onPress={async () => {
                await stop();
                await removeMockLibrary();
                bumpLibrary();
                toast.info('Sample library removed');
              }}
            />
          </>
        ) : null}

        <SectionHeader title="About" />
        <View className="gap-2 px-5">
          {Constants.executionEnvironment === ExecutionEnvironment.StoreClient ? (
            <Text variant="label" className="text-accent-soft">
              Running in Expo Go: background playback and lock-screen controls need a development build.
            </Text>
          ) : null}
          <Text variant="label">
            Sonara plays audio stored on your device. Spotify links are used for titles and artists only; Spotify audio is never downloaded or copied.
          </Text>
          <Text variant="label">
            Downloads come only from providers that explicitly allow offline use, such as public-domain and Creative Commons recordings on the Internet Archive. The license is shown for each download.
          </Text>
        </View>
      </ScrollView>
    </Screen>
  );
}
