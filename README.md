# Sonara

Offline-first music player built with Expo (SDK 58), React Native, TypeScript (strict), Expo Router,
react-native-screen-transitions, Reanimated, expo-audio, expo-sqlite and Zustand.

## Run

Dependencies are pinned to Expo SDK 58.1.1's own compatible set (`expo/bundledNativeModules.json`),
including `react-native-reanimated 4.7.1` with `react-native-worklets 0.13.0`. Install exactly as locked:

```bash
npm install
```

**Expo Go** (quickest):
```bash
npx expo start
```
Works for everything except two things Expo Go cannot do: background playback and lock-screen controls.
Settings shows a note when running there. Nothing crashes; audio simply stops when the app is backgrounded.

**Development build** (full feature set, including background audio and lock-screen controls):
```bash
npx expo run:ios      # or run:android
npx expo start --dev-client
```

No extra native modules are required: `react-native-teleport` is intentionally not installed, because
react-native-screen-transitions treats it as optional and only uses it for handoff/escapeClipping boundaries, which Sonara doesn't use.

```bash
npm run typecheck
```

## What is real, what is not

| Area | Status |
| --- | --- |
| Local file import (Files picker) → SQLite → playback, queue, shuffle/repeat, lock-screen controls | Implemented |
| Library, playlists (create/rename/delete), albums, artists, search, history, favorites | Implemented |
| Downloads: queue, concurrency, pause/resume, retry, cancel, duplicate + integrity checks | Implemented |
| Authorized download source: Internet Archive, only items with an explicit CC / public-domain license | Implemented |
| Music already on the phone (Android): listed in the library with no copying; the original file is played in place | Implemented. Needs the audio permission and a development build (Expo Go on Android cannot grant media-library access). iOS can't list the Music library, so it uses the file picker |
| Online search + streaming (no backend): Audius, Jamendo, Internet Archive | Implemented; calls the public APIs directly from the app |
| Online downloads | Only where the source allows it: Jamendo tracks with `audiodownload_allowed`, Internet Archive items with a CC/public-domain licence. Audius is stream-only |
| Discover (trending songs / artists by genre) | Implemented with Deezer's public chart endpoints (metadata only, no key). Tapping a song searches the open catalogues |
| YouTube links | Recognised for the video title only (oEmbed). Used to search the sources above. **Audio is never extracted or downloaded** |
| Spotify import (metadata only) | Implemented; **requires your own backend** (`backend/server.mjs`) |
| Spotify audio | Never downloaded or extracted. Imported tracks appear as "not downloaded" |
| Sample data (`src/data/mockData.ts`) | Dev-only, opt-in from Settings, not playable |

### Known limits
- Hiding a phone track in Sonara never deletes the file; rescans skip it.
- Local files take title/artist from the filename (`Artist - Title`); ID3 tags and embedded art are not read.
- Live Audius / Jamendo / Internet Archive responses were not testable in the build sandbox (no network); field names follow their public docs.
- Interrupted downloads are marked failed after an app restart (resume handles are in memory); use Retry.
- Spotify may restrict some playlists under client-credentials auth (private/editorial ones return an error shown in the UI).
- Type-checked and bundled for Android and iOS, but not yet run on a device or simulator; see the checklist below.

## Look and feel

A restrained, precise "instrument" look rather than a decorative one.

- **Colour**: neutral near-black (dark) and clean white (light) surfaces, hairline borders and a single flat violet accent. No gradients on controls and no glow effects.
- **Home**: greeting with a quiet library summary, four shortcuts (shuffle, favorites, discover, downloads), then simple rails. The Spotify import entry is no longer promoted on Home or in the Downloads empty state; the `/import` screens still exist in code.
- **Glass** (`GlassView`): used only for floating chrome (tab bar, mini player), sheets and toasts, with a real blur (`expo-blur`), a faint tint and a 1px top edge. Cards are flat surfaces.
- **Android blur**: Android can only blur a view wrapped in a `BlurTargetView`. Each `Screen` wraps itself and registers as the target when focused (`src/stores/blurTargetStore.ts`), so the bars and sheets blur the screen beneath them. Android 11 and older get a denser translucent tint instead of a blur.
- **Type**: Space Grotesk for titles, Instrument Sans for everything else.
- **Details**: the player ring has fine dial tick marks, and the player picks up a faint wash of the album's hue. All icons are Lucide; there are no emoji.

## Playlist covers

Playlists without their own artwork get a generated vinyl record (`src/components/music/VinylArt.tsx`).
The seed is stored as `artworkUri = "vinyl:<seed>"` and picks the colourway, groove density, track gaps,
label style and tonearm position, so every playlist looks different. Tap the cover in the "New playlist"
sheet to shuffle it. Imported Spotify playlists keep their real cover.

## Player extras

- **Live waveform ring**: the line that tracks playback is a circular waveform that moves with the music. While the player is open and playing, `expo-audio` streams PCM samples (`startVisualizer` in `playbackService.ts`); a small FFT (`src/utils/spectrum.ts`) turns them into 48 log-spaced bands that are mirrored around the ring, and bass hits give the artwork a light pulse. The sampling API is marked experimental in `expo-audio`, so the code checks `isAudioSamplingSupported` and, where samples are unavailable (or Reduce Motion is on), shows a calm static trace instead of faking motion. Sampling is only switched on while the player screen is open.
- **Sleep timer** (5-60 min or end of song) with a 5 s fade-out, from the timer button in the player.
- **Playback speed** quick control in the same sheet (also in Settings).
- **Lyrics** from [LRCLIB](https://lrclib.net) (free, no key). Time-synced lines follow playback; tap a line to seek.
- Playlist screen menu (rename / delete) and "Remove from this playlist" in a song's menu.

## Troubleshooting `expo prebuild`

`react-dom` and `react-native-web` are pinned to the Expo-bundled versions. Without `react-dom@19.3.0`,
npm resolves the latest optional peer (19.3.1), which requires React 19.3.1 and fails with `ERESOLVE`.
If you still see install errors, delete `node_modules` and `package-lock.json`, run `npm install`, then
`npx expo prebuild --clean`.

## Not included, on purpose
Third-party "downloader" APIs (for Spotify or SoundCloud, e.g. on RapidAPI) are not used: they work by extracting
audio the services don't license for download. Spotify is metadata-only; SoundCloud would need its official API and
per-track download permission. A RapidAPI key shipped in an app can also be extracted by anyone.

## Online sources
Audius and the Internet Archive need no setup. For Jamendo, create a free client id at
https://devportal.jamendo.com and put it in `.env` as `EXPO_PUBLIC_JAMENDO_CLIENT_ID`
(a client id is meant to ship inside apps; it is not a secret). Online tracks are saved to the
library with their licence, stream when played, and download for offline only when permitted.
Stream URLs are fetched fresh each time and never stored. Re-check each provider's current terms before releasing.

## Spotify backend
```bash
SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... node backend/server.mjs
```
Then set `EXPO_PUBLIC_SPOTIFY_PROXY_URL` (see `.env.example`). The proxy is GET-only and allowlists track/album/playlist paths.

## Manual verification checklist
- [ ] Import local files, play, background, lock-screen controls
- [ ] Unplug headphones / incoming call pauses and UI reflects it
- [ ] Kill and relaunch: library, queue and settings persist
- [ ] Airplane mode: downloaded tracks play, undownloaded are marked unavailable
- [ ] Mini player → Now Playing zoom, sheets, swipe-back on iOS and Android
- [ ] Light and dark themes, small and large phones
