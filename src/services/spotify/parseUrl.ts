export type SpotifyResourceType = 'track' | 'album' | 'playlist';

export interface SpotifyResource {
  type: SpotifyResourceType;
  id: string;
}

const ID = /^[A-Za-z0-9]{22}$/;

/**
 * Accepts open.spotify.com URLs (with optional locale segment like /intl-fr/
 * and query strings) and spotify:type:id URIs. Returns null if invalid.
 */
export function parseSpotifyUrl(input: string): SpotifyResource | null {
  const text = input.trim();
  if (!text) return null;

  const uri = text.match(/^spotify:(track|album|playlist):([A-Za-z0-9]+)$/);
  if (uri?.[1] && uri[2] && ID.test(uri[2])) {
    return { type: uri[1] as SpotifyResourceType, id: uri[2] };
  }

  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.hostname !== 'open.spotify.com') return null;

  const parts = url.pathname.split('/').filter(Boolean);
  const start = parts[0]?.startsWith('intl-') ? 1 : 0;
  const type = parts[start];
  const id = parts[start + 1];
  if ((type === 'track' || type === 'album' || type === 'playlist') && id && ID.test(id)) {
    return { type, id };
  }
  return null;
}

export function describeInvalidUrl(input: string): string {
  if (!input.trim()) return 'Paste a Spotify link to begin.';
  return 'That doesn’t look like a Spotify track, album or playlist link.';
}
