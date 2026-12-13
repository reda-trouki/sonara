import '../global.css';

import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
} from '@expo-google-fonts/instrument-sans';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Text, View, useWindowDimensions } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { BlankStack } from 'react-native-screen-transitions/expo-router';
import { Uniwind, useUniwind } from 'uniwind';
import { ToastHost } from '@/components/ui/ToastHost';
import { createTransitions } from '@/navigation/transitions';
import { restorePlayback } from '@/services/audio/playbackService';
import { initDatabase } from '@/services/database/db';
import { syncDeviceMusic } from '@/features/library/deviceMusic';
import { toast } from '@/stores/uiStore';
import { recoverInterruptedDownloads } from '@/services/downloads/downloadManager';
import { useSettingsStore } from '@/stores/settingsStore';
import { palette } from '@/theme';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
  });
  const [dbReady, setDbReady] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);
  const themePref = useSettingsStore((s) => s.theme);
  // The library positions sheets from the window height. If the real root view is
  // taller (Android edge-to-edge can report a shorter window), pass the difference
  // so sheets still reach the bottom of the screen.
  const windowHeight = useWindowDimensions().height;
  const [rootHeight, setRootHeight] = useState(0);
  const bottomGap = rootHeight > 0 ? Math.min(200, Math.max(0, Math.round(rootHeight - windowHeight))) : 0;
  const t = useMemo(() => createTransitions({ bottomGap }), [bottomGap]);
  const { theme } = useUniwind();

  useEffect(() => {
    Uniwind.setTheme(themePref);
  }, [themePref]);

  useEffect(() => {
    initDatabase()
      .then(() => setDbReady(true))
      .catch((e: unknown) => setDbError(e instanceof Error ? e.message : 'Database failed to open'));
  }, []);

  const ready = (fontsLoaded || !!fontError) && (dbReady || !!dbError);

  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
    if (dbReady) {
      void restorePlayback();
      void recoverInterruptedDownloads();
      void syncDeviceMusic().then((n) => {
        if (n > 0) toast.success(`Added ${n} ${n === 1 ? 'song' : 'songs'} from this phone`);
      });
    }
  }, [ready, dbReady]);

  if (!ready) return null;

  if (dbError) {
    return (
      <View style={{ flex: 1, backgroundColor: palette.dark.background, justifyContent: 'center', padding: 32 }}>
        <Text style={{ color: palette.dark.foreground, fontSize: 20, fontWeight: '600' }}>
          Sonara couldn’t open its library
        </Text>
        <Text style={{ color: palette.dark.muted, marginTop: 8 }}>
          {dbError}. Restart the app. If this keeps happening, reinstalling will reset local data.
        </Text>
      </View>
    );
  }

  const colors = theme === 'light' ? palette.light : palette.dark;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <SafeAreaProvider>
        <View
          style={{ flex: 1, backgroundColor: colors.background }}
          onLayout={(e) => setRootHeight(e.nativeEvent.layout.height)}
        >
          <StatusBar style={theme === 'light' ? 'dark' : 'light'} />
          <BlankStack screenOptions={{ ...t.slideFromRight }}>
            <BlankStack.Screen name="(tabs)" options={{ gestureEnabled: false }} />
            <BlankStack.Screen name="player/index" options={t.fullScreenSheet} />
            <BlankStack.Screen name="queue" options={t.queueSheet} />
            <BlankStack.Screen name="sheets/track-actions" options={t.actionSheet} />
            <BlankStack.Screen name="sheets/playlist-editor" options={t.topModal} />
            <BlankStack.Screen name="sheets/add-to-playlist" options={t.actionSheet} />
            <BlankStack.Screen name="sheets/player-tools" options={t.actionSheet} />
          </BlankStack>
          <ToastHost />
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
