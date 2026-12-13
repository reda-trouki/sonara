import { describeLicense } from '@/services/providers/internetArchive';
import { getJson } from './http';
import { type CatalogDownload, type CatalogProvider, type CatalogTrack, CatalogError } from './types';

const API = 'https://api.jamendo.com/v3.0';
const clientId = process.env.EXPO_PUBLIC_JAMENDO_CLIENT_ID ?? '';

interface JamendoTrack {
  id: string;
  name: string;
  artist_name: string;
  album_name?: string;
  duration?: number;
  image?: string;
  audio?: string;
  audiodownload?: string;
  audiodownload_allowed?: boolean;
  license_ccurl?: string;
  shareurl?: string;
}
interface JamendoResponse {
  headers?: { status?: string; error_message?: string };
  results?: JamendoTrack[];
}

async function call(params: Record<string, string>, signal?: AbortSignal): Promise<JamendoTrack[]> {
  const qs = new URLSearchParams({
    client_id: clientId,
    format: 'json',
    audioformat: 'mp32',
    audiodlformat: 'mp32',
    imagesize: '300',
    include: 'licenses',
    ...params,
  });
  const data = await getJson<JamendoResponse>(`${API}/tracks/?${qs}`, 'Jamendo', signal);
  if (data.headers?.status && data.headers.status !== 'success') {
    throw new CatalogError(data.headers.error_message ?? 'Jamendo rejected the request.', 'server');
  }
  return data.results ?? [];
}

const licenseOf = (t: JamendoTrack) => {
  const l = describeLicense(t.license_ccurl);
  return l ? { label: l.label, url: l.url } : null;
};

/**
 * Jamendo: Creative Commons music with a free developer client id (no backend).
 * Downloads are offered only when the API says the artist allows it.
 */
export const jamendoProvider: CatalogProvider = {
  id: 'jamendo',
  name: 'Jamendo',
  terms: 'Creative Commons music. Downloads only where the artist allows them.',
  supportsDownload: true,
  isConfigured: () => clientId.length > 0,
  setupHint: 'Add a free client id from devportal.jamendo.com as EXPO_PUBLIC_JAMENDO_CLIENT_ID.',

  async search(query, signal) {
    const rows = await call({ search: query, limit: '20', order: 'relevance' }, signal);
    const out: CatalogTrack[] = [];
    for (const t of rows) {
      if (!t.id || !t.name) continue;
      out.push({
        provider: 'jamendo',
        providerTrackId: t.id,
        title: t.name,
        artist: t.artist_name,
        album: t.album_name || null,
        artworkUrl: t.image || null,
        duration: t.duration ?? 0,
        externalUrl: t.shareurl ?? `https://www.jamendo.com/track/${t.id}`,
        canStream: true,
        canDownload: t.audiodownload_allowed === true && !!t.audiodownload,
        license: licenseOf(t),
      });
    }
    return out;
  },

  async getStreamUrl(id, signal) {
    const [t] = await call({ id }, signal);
    if (!t?.audio) throw new CatalogError('This track is no longer available on Jamendo.', 'not-found');
    return t.audio;
  },

  async getDownload(id, signal): Promise<CatalogDownload> {
    const [t] = await call({ id }, signal);
    if (!t) throw new CatalogError('This track is no longer available on Jamendo.', 'not-found');
    if (!t.audiodownload_allowed || !t.audiodownload) {
      throw new CatalogError('The artist doesn’t allow downloading this track. You can still stream it.', 'not-allowed');
    }
    return { url: t.audiodownload, extension: 'mp3', sizeBytes: null, license: licenseOf(t) };
  },
};
