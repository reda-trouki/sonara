import type { Track } from '@/types';

/**
 * DEVELOPMENT SAMPLE DATA ONLY.
 *
 * These tracks are metadata with no audio file: they are never playable and
 * are marked source: 'mock'. They exist so empty screens can be previewed.
 * Seeding is opt-in from Settings → Developer, and is fully removable.
 * Real data comes from local import (working) and the Spotify/provider
 * services (see services/spotify, services/downloads).
 */
export interface MockSeed {
  title: string;
  artist: string;
  album: string;
  duration: number;
}

export const MOCK_TRACKS: readonly MockSeed[] = [
  { title: 'Slow Tide', artist: 'Harbor Lights', album: 'Low Season', duration: 214 },
  { title: 'Paper Planes at Noon', artist: 'Harbor Lights', album: 'Low Season', duration: 187 },
  { title: 'Static Bloom', artist: 'Mira Voss', album: 'Glasshouse', duration: 241 },
  { title: 'Cold Open', artist: 'Mira Voss', album: 'Glasshouse', duration: 203 },
  { title: 'Night Bus Home', artist: 'The Ferns', album: 'Small Hours', duration: 262 },
  { title: 'Violet Hour', artist: 'The Ferns', album: 'Small Hours', duration: 229 },
  { title: 'Undertow', artist: 'Okta', album: 'Signal Fire', duration: 198 },
  { title: 'Weather Report', artist: 'Okta', album: 'Signal Fire', duration: 255 },
];

export const MOCK_PLAYLIST_NAME = 'Sample playlist';

export type MockTrackInput = Pick<Track, 'title' | 'artist' | 'album' | 'duration'>;
