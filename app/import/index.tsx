import { router } from 'expo-router';
import { AlertCircle, Link2, ServerOff } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from 'react-native';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Text } from '@/components/ui/Text';
import { fetchSpotifyResource, isSpotifyConfigured } from '@/services/spotify/spotifyClient';
import { describeInvalidUrl, parseSpotifyUrl } from '@/services/spotify/parseUrl';
import { SpotifyError } from '@/services/spotify/types';
import { useImportSession } from '@/stores/importSession';
import { glassStyle, useColors } from '@/theme';

export default function ImportScreen() {
  const colors = useColors();
  const [url, setUrl] = useState('');
  const [touched, setTouched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const parsed = parseSpotifyUrl(url);
  const fieldError = touched && url.trim() && !parsed ? describeInvalidUrl(url) : null;

  const submit = async () => {
    setTouched(true);
    setError(null);
    if (!parsed) return;
    abort.current?.abort();
    const ctrl = new AbortController();
    abort.current = ctrl;
    setLoading(true);
    try {
      const collection = await fetchSpotifyResource(parsed, ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (collection.tracks.length === 0) {
        setError('No importable songs were found. Podcasts and local files are skipped.');
        return;
      }
      useImportSession.setState({ collection });
      router.push('/import/preview');
    } catch (e) {
      if (ctrl.signal.aborted) return;
      if (e instanceof SpotifyError) {
        setError(
          e.kind === 'rate-limited' && e.retryAfterSeconds
            ? `Spotify asked us to slow down. Try again in ${e.retryAfterSeconds} seconds.`
            : e.message,
        );
      } else {
        setError('Something went wrong while reading that link. Try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isSpotifyConfigured()) {
    return (
      <Screen>
        <ScreenHeader title="Import from Spotify" />
        <EmptyState
          icon={ServerOff}
          title="Spotify import isn’t set up"
          description="Importing needs your own small backend that holds the Spotify credentials. See the README, then set EXPO_PUBLIC_SPOTIFY_PROXY_URL."
          actionLabel="Go back"
          onAction={() => router.back()}
        />
      </Screen>
    );
  }

  return (
    <Screen>
      <ScreenHeader title="Import from Spotify" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1">
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerClassName="px-5 pb-10 pt-4">
          <Text variant="body" className="text-muted">
            Paste a playlist, album or track link. Sonara reads the titles and artists only. No Spotify audio is copied or downloaded.
          </Text>
          <Text variant="label" className="mb-2 mt-6">Spotify link</Text>
          <View
            className="h-12 flex-row items-center gap-2.5 rounded-md px-3.5"
            style={[glassStyle(colors), fieldError ? { borderColor: colors.danger } : null]}
          >
            <Link2 size={18} color={colors.faint} />
            <TextInput
              value={url}
              onChangeText={(t) => {
                setUrl(t);
                setError(null);
              }}
              onBlur={() => setTouched(true)}
              onSubmitEditing={() => void submit()}
              placeholder="https://open.spotify.com/playlist/…"
              placeholderTextColor={colors.faint}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              returnKeyType="go"
              selectionColor={colors.accent}
              accessibilityLabel="Spotify link"
              className="h-full flex-1 font-ui text-[15px] text-foreground"
            />
          </View>
          {fieldError ? (
            <Text variant="caption" className="mt-2 text-danger" accessibilityLiveRegion="polite">{fieldError}</Text>
          ) : null}
          {error ? (
            <View className="mt-4 flex-row items-start gap-2.5 rounded-md border border-glass-border bg-white/5 p-3.5" accessibilityLiveRegion="polite">
              <AlertCircle size={18} color={colors.danger} />
              <Text variant="label" className="flex-1 text-foreground">{error}</Text>
            </View>
          ) : null}
          <Button
            label={loading ? 'Reading link…' : 'Preview import'}
            loading={loading}
            disabled={!url.trim()}
            onPress={() => void submit()}
            className="mt-6"
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
