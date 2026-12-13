import { getJson } from './http';
import { type CatalogProvider, type CatalogTrack, CatalogError } from './types';

const API = 'https://api.audius.co/v1';
const APP = 'Sonara';

interface AudiusTrack {
  id: string;
  title: string;
  duration?: number;
  permalink?: string;
  is_streamable?: boolean;
  is_stream_gated?: boolean;
  is_unlisted?: boolean;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string } | null;
  user?: { name?: string; handle?: string };
}

/**
 * Audius public API: search and streaming, no key or backend. Streaming only:
 * Audius download rights are set per track and are not offered here.
 * Gated (follow / tip / purchase) tracks are skipped.
 */
export const audiusProvider: CatalogProvider = {
  id: 'audius',
  name: 'Audius',
  terms: 'Independent artists, streaming only. Downloads are not offered.',
  supportsDownload: false,
  isConfigured: () => true,

  async search(query, signal) {
    const params = new URLSearchParams({ query, limit: '20', app_name: APP });
    const data = await getJson<{ data?: AudiusTrack[] }>(`${API}/tracks/search?${params}`, 'Audius', signal);
    const out: CatalogTrack[] = [];
    for (const t of data.data ?? []) {
      if (!t.id || !t.title) continue;
      if (t.is_streamable === false || t.is_stream_gated || t.is_unlisted) continue;
      out.push({
        provider: 'audius',
        providerTrackId: t.id,
        title: t.title,
        artist: t.user?.name ?? t.user?.handle ?? 'Unknown artist',
        album: null,
        artworkUrl: t.artwork?.['480x480'] ?? t.artwork?.['150x150'] ?? null,
        duration: t.duration ?? 0,
        externalUrl: t.permalink ? `https://audius.co${t.permalink}` : 'https://audius.co',
        canStream: true,
        canDownload: false,
        license: null,
      });
    }
    return out;
  },

  async getStreamUrl(id, signal) {
    // Audius answers this URL with a redirect to the audio file; the player follows it.
    // Ask once for the resolved location so a removed or gated track fails with a clear message.
    const params = new URLSearchParams({ app_name: APP, no_redirect: 'true' });
    try {
      const data = await getJson<{ data?: string }>(`${API}/tracks/${encodeURIComponent(id)}/stream?${params}`, 'Audius', signal);
      if (typeof data.data === 'string' && data.data.startsWith('http')) return data.data;
    } catch (e) {
      if (e instanceof CatalogError && e.kind === 'network') throw e;
      if (signal?.aborted) throw e;
    }
    return `${API}/tracks/${encodeURIComponent(id)}/stream?app_name=${APP}`;
  },
};
