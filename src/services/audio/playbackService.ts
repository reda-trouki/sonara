import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  type AudioPlayer,
  type AudioStatus,
  createAudioPlayer,
  setAudioModeAsync,
} from 'expo-audio';
import { File } from 'expo-file-system';
import * as Network from 'expo-network';
import { resolveStreamUrl } from '@/services/catalog';
import {
  getLastPlayed,
  recordPlay,
  updateLastPosition,
} from '@/services/database/libraryRepository';
import { clearLocalFile, getTracksByIds } from '@/services/database/trackRepository';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSleepStore } from '@/stores/sleepStore';
import { cancelRelax, pushSample, relaxLevels } from './audioLevels';
import { selectCurrentTrack, usePlaybackStore, useProgressStore } from '@/stores/playbackStore';
import type { RepeatMode, Track } from '@/types';
import { clamp } from '@/utils/format';

/**
 * The single audio engine for the whole app. Screens never create their own
 * player: they call these functions and read usePlaybackStore /
 * useProgressStore. Mini player and full player therefore always agree.
 */

const QUEUE_KEY = 'sonara.queue.v1';
const RESTART_THRESHOLD_SECONDS = 3;

let player: AudioPlayer | null = null;
let audioReady: Promise<void> | null = null;
/** Bumped on every load so late status events from an old source are ignored. */
let loadToken = 0;
let endedHandledForToken = -1;
let lastPersistedPosition = 0;
let persistTimer: ReturnType<typeof setTimeout> | null = null;

const hasLocalAudio = (track: Track): boolean => track.downloadStatus === 'downloaded' && !!track.localFilePath;

/** Downloaded tracks always play; online-catalogue tracks play by streaming. */
export const isPlayable = (track: Track | null | undefined): boolean =>
  !!track && (hasLocalAudio(track) || track.source === 'online');

function ensureAudioMode(): Promise<void> {
  if (!audioReady) {
    const base = {
      playsInSilentMode: true,
      // doNotMix is required for lock screen controls to attach to our player.
      interruptionMode: 'doNotMix',
    } as const;
    // Expo Go cannot run in the background; fall back to foreground-only audio
    // there instead of failing playback.
    audioReady = setAudioModeAsync({ ...base, shouldPlayInBackground: true })
      .catch(() => setAudioModeAsync({ ...base, shouldPlayInBackground: false }))
      .catch((e: unknown) => {
        audioReady = null;
        throw e;
      });
  }
  return audioReady;
}

function getPlayer(): AudioPlayer {
  if (!player) {
    player = createAudioPlayer(null, { updateInterval: 250 });
    player.addListener('playbackStatusUpdate', onStatus);
  }
  return player;
}

const set = usePlaybackStore.setState;
const get = usePlaybackStore.getState;

/* ------------------------------------------------------------------ */
/* Status handling                                                     */
/* ------------------------------------------------------------------ */

function onStatus(status: AudioStatus): void {
  const track = selectCurrentTrack(get());
  const duration = status.duration > 0 ? status.duration : (track?.duration ?? 0);

  const progress = useProgressStore.getState();
  if (
    Math.abs(progress.position - status.currentTime) > 0.01 ||
    Math.abs(progress.duration - duration) > 0.01
  ) {
    useProgressStore.setState({ position: status.currentTime, duration });
  }

  const s = get();
  if (
    s.isPlaying !== status.playing ||
    s.isBuffering !== status.isBuffering ||
    s.isReady !== status.isLoaded
  ) {
    set({ isPlaying: status.playing, isBuffering: status.isBuffering, isReady: status.isLoaded });
  }

  if (status.playing) maybePersistPosition(status.currentTime);

  if (status.didJustFinish && endedHandledForToken !== loadToken) {
    endedHandledForToken = loadToken;
    void handleEnded();
  }
}

async function handleEnded(): Promise<void> {
  if (useSleepStore.getState().atEndOfTrack) {
    // Sleep timer set to "end of this song": stay stopped.
    useSleepStore.setState({ atEndOfTrack: false });
    persistNow();
    return;
  }
  const { repeat } = get();
  if (repeat === 'one') {
    await seek(0);
    getPlayer().play();
    return;
  }
  await advance({ manual: false });
}

/* ------------------------------------------------------------------ */
/* Loading                                                             */
/* ------------------------------------------------------------------ */

function toFileUri(path: string): string {
  return path.startsWith('file://') ? path : `file://${path}`;
}

function lockScreenMetadata(track: Track) {
  const art = track.artworkUri;
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.album ?? undefined,
    artworkUrl: art && /^(https?|file):\/\//.test(art) ? art : undefined,
  };
}

async function loadIndex(
  index: number,
  options: { autoplay: boolean; startPosition?: number },
): Promise<boolean> {
  const track = get().queue[index];
  if (!track) return false;

  if (!isPlayable(track)) {
    set({ error: `“${track.title}” has no audio file on this device yet.` });
    return false;
  }

  let uri: string;
  if (hasLocalAudio(track) && track.localFilePath) {
    uri = toFileUri(track.localFilePath);
    if (!new File(uri).exists) {
      if (track.source === 'device') {
        set({ error: `“${track.title}” is no longer on this phone.` });
        return false;
      }
      // The file was removed outside the app; reflect that in the database.
      await clearLocalFile(track.id);
      patchQueueTrack(track.id, { localFilePath: null, downloadStatus: 'none' });
      if (track.source !== 'online') {
        set({ error: `The audio file for “${track.title}” is missing.` });
        return false;
      }
      return loadIndex(index, options); // fall back to streaming
    }
  } else {
    try {
      const net = await Network.getNetworkStateAsync();
      if (net.isConnected === false || net.isInternetReachable === false) {
        set({ error: 'You’re offline. Download this track to play it without a connection.' });
        return false;
      }
      uri = await resolveStreamUrl(track.externalId);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : `Couldn’t stream “${track.title}”.` });
      return false;
    }
  }

  await ensureAudioMode();
  const token = ++loadToken;
  const p = getPlayer();

  set({ index, error: null, isReady: false });
  useProgressStore.setState({ position: options.startPosition ?? 0, duration: track.duration });

  p.replace({ uri });
  p.setPlaybackRate(useSettingsStore.getState().playbackRate);
  if (options.startPosition && options.startPosition > 1) {
    await p.seekTo(options.startPosition);
  }
  if (token !== loadToken) return true; // superseded by a newer load

  try {
    p.setActiveForLockScreen(true, lockScreenMetadata(track), {
      showSeekForward: false,
      showSeekBackward: false,
      showNextTrack: false,
      showPreviousTrack: false,
    });
  } catch {
    // Lock-screen controls are unavailable in Expo Go; playback is unaffected.
  }

  if (options.autoplay) {
    p.play();
    void recordPlay(track.id, options.startPosition ?? 0).catch(() => undefined);
  }
  schedulePersist();
  return true;
}

function patchQueueTrack(id: string, patch: Partial<Track>): void {
  const apply = (t: Track) => (t.id === id ? { ...t, ...patch } : t);
  set((s) => ({ queue: s.queue.map(apply), baseQueue: s.baseQueue.map(apply) }));
}

/* ------------------------------------------------------------------ */
/* Queue helpers                                                       */
/* ------------------------------------------------------------------ */

function shuffled<T>(items: readonly T[], keepFirst?: T): T[] {
  const rest = keepFirst === undefined ? [...items] : items.filter((i) => i !== keepFirst);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = rest[i] as T;
    rest[i] = rest[j] as T;
    rest[j] = a;
  }
  return keepFirst === undefined ? rest : [keepFirst, ...rest];
}

function nextPlayableIndex(from: number, direction: 1 | -1, wrap: boolean): number {
  const { queue } = get();
  const n = queue.length;
  for (let step = 1; step <= n; step++) {
    let i = from + direction * step;
    if (i < 0 || i >= n) {
      if (!wrap) return -1;
      i = ((i % n) + n) % n;
    }
    if (i === from) return -1;
    if (isPlayable(queue[i])) return i;
  }
  return -1;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export interface PlayOptions {
  startIndex?: number;
  /** Force shuffle on/off for this queue; defaults to the current setting. */
  shuffle?: boolean;
}

/** Replace the queue and start playing. Returns false if nothing was playable. */
export async function playTracks(tracks: readonly Track[], options: PlayOptions = {}): Promise<boolean> {
  if (tracks.length === 0) return false;
  const startIndex = clamp(options.startIndex ?? 0, 0, tracks.length - 1);
  const wantShuffle = options.shuffle ?? get().shuffle;
  const first = tracks[startIndex];
  if (!first) return false;

  const base = [...tracks];
  const queue = wantShuffle ? shuffled(base, first) : base;
  set({ baseQueue: base, queue, shuffle: wantShuffle, index: wantShuffle ? 0 : startIndex });

  const ok = await loadIndex(get().index, { autoplay: true });
  if (!ok) {
    // Tapped track unplayable: try the next playable one in the queue.
    const next = nextPlayableIndex(get().index, 1, true);
    if (next >= 0) return loadIndex(next, { autoplay: true });
  }
  return ok;
}

export async function playQueueIndex(index: number): Promise<boolean> {
  return loadIndex(index, { autoplay: true });
}

export function togglePlay(): void {
  const s = get();
  if (!selectCurrentTrack(s)) return;
  const p = getPlayer();
  cancelFade();
  if (s.isPlaying) {
    p.pause();
    persistNow();
  } else {
    const { position, duration } = useProgressStore.getState();
    if (duration > 0 && position >= duration - 0.25) void p.seekTo(0);
    void ensureAudioMode().then(() => getPlayer().play());
  }
}

let sampleSub: { remove: () => void } | null = null;

/**
 * Starts streaming PCM samples to the waveform. Returns false when this device or
 * build cannot provide them (the player then shows a calm, static waveform).
 * Only run while the player screen is open: sampling has a cost.
 */
export function startVisualizer(): boolean {
  try {
    const p = getPlayer();
    if (!p.isAudioSamplingSupported) return false;
    cancelRelax();
    p.setAudioSamplingEnabled(true); // safe to repeat; loading a new source can reset it
    if (!sampleSub) sampleSub = p.addListener('audioSampleUpdate', (data) => pushSample(data.channels));
    return true;
  } catch {
    return false;
  }
}

export function stopVisualizer(): void {
  try {
    sampleSub?.remove();
    sampleSub = null;
    player?.setAudioSamplingEnabled(false);
  } catch {
    /* player may be released */
  }
  relaxLevels();
}

let fadeTimer: ReturnType<typeof setInterval> | null = null;

function cancelFade(): void {
  if (fadeTimer) clearInterval(fadeTimer);
  fadeTimer = null;
  try {
    if (player) player.volume = 1;
  } catch {
    /* player may be released */
  }
}

/** Ramp the volume to zero, then pause and restore volume. Used by the sleep timer. */
export function fadeOutAndPause(ms: number): void {
  if (!player || !get().isPlaying) return;
  cancelFade();
  const startedAt = Date.now();
  fadeTimer = setInterval(() => {
    const t = Math.min(1, (Date.now() - startedAt) / ms);
    try {
      if (player) player.volume = 1 - t;
    } catch {
      /* ignore */
    }
    if (t >= 1) {
      if (fadeTimer) clearInterval(fadeTimer);
      fadeTimer = null;
      pause();
      cancelFade(); // restores volume for the next play
    }
  }, 100);
}

export function pause(): void {
  if (player && get().isPlaying) player.pause();
  persistNow();
}

export function resume(): void {
  if (selectCurrentTrack(get())) void ensureAudioMode().then(() => getPlayer().play());
}

export async function seek(seconds: number): Promise<void> {
  const { duration } = useProgressStore.getState();
  const target = clamp(seconds, 0, duration > 0 ? duration : Number.MAX_SAFE_INTEGER);
  useProgressStore.setState({ position: target });
  await getPlayer().seekTo(target);
}

async function advance(opts: { manual: boolean }): Promise<void> {
  const { index, repeat } = get();
  const wrap = repeat === 'all' || opts.manual;
  const next = nextPlayableIndex(index, 1, wrap);
  if (next >= 0) {
    const ok = await loadIndex(next, { autoplay: true });
    if (ok) return;
  }
  // End of queue: stop at the start of the last track, paused.
  getPlayer().pause();
  await seek(0);
}

export async function next(): Promise<void> {
  await advance({ manual: true });
}

export async function previous(): Promise<void> {
  const { position } = useProgressStore.getState();
  if (position > RESTART_THRESHOLD_SECONDS) {
    await seek(0);
    return;
  }
  // Manual "previous" always wraps, matching what listeners expect.
  const prev = nextPlayableIndex(get().index, -1, true);
  if (prev >= 0) await loadIndex(prev, { autoplay: true });
  else await seek(0);
}

export function setShuffle(enabled: boolean): void {
  const s = get();
  const current = selectCurrentTrack(s);
  if (enabled === s.shuffle) return;
  if (!current) {
    set({ shuffle: enabled });
    return;
  }
  if (enabled) {
    const queue = shuffled(s.baseQueue, current);
    set({ shuffle: true, queue, index: 0 });
  } else {
    const index = Math.max(0, s.baseQueue.findIndex((t) => t.id === current.id));
    set({ shuffle: false, queue: [...s.baseQueue], index });
  }
  schedulePersist();
}

export function setRepeat(mode: RepeatMode): void {
  set({ repeat: mode });
  schedulePersist();
}

export function cycleRepeat(): RepeatMode {
  const order: RepeatMode[] = ['off', 'all', 'one'];
  const nextMode = order[(order.indexOf(get().repeat) + 1) % order.length] ?? 'off';
  setRepeat(nextMode);
  return nextMode;
}

export function addToQueue(tracks: readonly Track[]): void {
  if (tracks.length === 0) return;
  set((s) => ({
    queue: [...s.queue, ...tracks],
    baseQueue: [...s.baseQueue, ...tracks],
    index: s.index === -1 ? 0 : s.index,
  }));
  schedulePersist();
}

export function playNext(tracks: readonly Track[]): void {
  if (tracks.length === 0) return;
  set((s) => {
    const at = s.index + 1;
    const queue = [...s.queue.slice(0, at), ...tracks, ...s.queue.slice(at)];
    const current = s.queue[s.index];
    const baseAt = current ? s.baseQueue.findIndex((t) => t.id === current.id) + 1 : s.baseQueue.length;
    const baseQueue = [...s.baseQueue.slice(0, baseAt), ...tracks, ...s.baseQueue.slice(baseAt)];
    return { queue, baseQueue };
  });
  schedulePersist();
}

export async function removeFromQueue(queueIndex: number): Promise<void> {
  const s = get();
  const removed = s.queue[queueIndex];
  if (!removed) return;

  const queue = s.queue.filter((_, i) => i !== queueIndex);
  const baseQueue = s.baseQueue.filter((t) => t.id !== removed.id);

  if (queueIndex === s.index) {
    if (queue.length === 0) {
      stop();
      return;
    }
    const nextIndex = Math.min(queueIndex, queue.length - 1);
    set({ queue, baseQueue });
    const wasPlaying = s.isPlaying;
    const ok = await loadIndex(nextIndex, { autoplay: wasPlaying });
    if (!ok) set({ index: nextIndex });
    return;
  }
  set({ queue, baseQueue, index: queueIndex < s.index ? s.index - 1 : s.index });
  schedulePersist();
}

export function moveInQueue(from: number, to: number): void {
  const s = get();
  if (from === to || from < 0 || to < 0 || from >= s.queue.length || to >= s.queue.length) return;
  const queue = [...s.queue];
  const [moved] = queue.splice(from, 1);
  if (!moved) return;
  queue.splice(to, 0, moved);

  // Keep `index` pointing at the same track.
  let index = s.index;
  if (from === s.index) index = to;
  else if (from < s.index && to >= s.index) index = s.index - 1;
  else if (from > s.index && to <= s.index) index = s.index + 1;

  set({ queue, index, baseQueue: s.shuffle ? s.baseQueue : [...queue] });
  schedulePersist();
}

/** Keep only the track that is playing now. */
export function clearUpcoming(): void {
  const current = selectCurrentTrack(get());
  if (!current) return;
  set({ queue: [current], baseQueue: [current], index: 0 });
  schedulePersist();
}

export function stop(): void {
  loadToken++;
  if (player) {
    player.pause();
    try {
      player.clearLockScreenControls();
    } catch {
      // Not available in Expo Go.
    }
  }
  set({ queue: [], baseQueue: [], index: -1, isPlaying: false, isBuffering: false, isReady: false });
  useProgressStore.setState({ position: 0, duration: 0 });
  void AsyncStorage.removeItem(QUEUE_KEY);
}

export function applyPlaybackRate(rate: number): void {
  player?.setPlaybackRate(rate);
}

/** Keep queue entries in sync when a track is edited elsewhere (e.g. favorited). */
export function syncTrack(id: string, patch: Partial<Track>): void {
  patchQueueTrack(id, patch);
}

/* ------------------------------------------------------------------ */
/* Persistence                                                         */
/* ------------------------------------------------------------------ */

interface PersistedQueue {
  baseIds: string[];
  orderIds: string[];
  index: number;
  shuffle: boolean;
  repeat: RepeatMode;
  position: number;
}

function schedulePersist(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(persistNow, 400);
}

function maybePersistPosition(position: number): void {
  if (Math.abs(position - lastPersistedPosition) >= 5) persistNow();
}

function persistNow(): void {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const s = get();
  const current = selectCurrentTrack(s);
  if (!current) return;
  const position = useProgressStore.getState().position;
  lastPersistedPosition = position;
  const payload: PersistedQueue = {
    baseIds: s.baseQueue.map((t) => t.id),
    orderIds: s.queue.map((t) => t.id),
    index: s.index,
    shuffle: s.shuffle,
    repeat: s.repeat,
    position,
  };
  void AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(payload)).catch(() => undefined);
  void updateLastPosition(current.id, position).catch(() => undefined);
}

/**
 * Call once at startup. Restores the last queue paused at its saved position
 * (when enabled in settings). Falls back to the most recent history entry.
 */
export async function restorePlayback(): Promise<void> {
  if (!useSettingsStore.getState().restoreQueueOnLaunch) return;
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as PersistedQueue;
      const tracks = await getTracksByIds(Array.from(new Set([...saved.baseIds, ...saved.orderIds])));
      const byId = new Map(tracks.map((t) => [t.id, t]));
      const pick = (ids: string[]) => ids.map((id) => byId.get(id)).filter((t): t is Track => !!t);
      const queue = pick(saved.orderIds);
      if (queue.length > 0) {
        const index = clamp(saved.index, 0, queue.length - 1);
        set({
          queue,
          baseQueue: pick(saved.baseIds),
          index,
          shuffle: saved.shuffle,
          repeat: saved.repeat,
        });
        await loadIndex(index, { autoplay: false, startPosition: saved.position });
        return;
      }
    }
    const last = await getLastPlayed();
    if (last && isPlayable(last.track)) {
      set({ queue: [last.track], baseQueue: [last.track], index: 0 });
      await loadIndex(0, { autoplay: false, startPosition: last.position });
    }
  } catch {
    // A corrupt snapshot must never block app start.
    await AsyncStorage.removeItem(QUEUE_KEY);
  }
}
