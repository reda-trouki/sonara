import { describeLicense, internetArchiveProvider } from '@/services/providers/internetArchive';
import { getJson } from './http';
import { type CatalogDownload, type CatalogProvider, type CatalogTrack, CatalogError } from './types';

interface Doc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  licenseurl?: string;
}
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));

async function resolve(id: string, signal?: AbortSignal): Promise<CatalogDownload> {
  const found = await searchOne(id, signal);
  const license = found ? describeLicense(found.licenseurl) : null;
  if (!license) throw new CatalogError('This item has no clear open licence, so it can’t be played or saved.', 'not-allowed');
  const r = await internetArchiveProvider.resolveDownload(
    { providerId: 'internet-archive', itemId: id, title: '', artist: '', score: 1, license },
    signal,
  );
  return { url: r.url, extension: r.extension, sizeBytes: r.sizeBytes, license };
}

async function searchOne(id: string, signal?: AbortSignal): Promise<Doc | undefined> {
  const params = new URLSearchParams({ q: `identifier:("${id.replace(/["\\]/g, '')}")`, output: 'json', rows: '1' });
  for (const f of ['identifier', 'title', 'creator', 'licenseurl']) params.append('fl[]', f);
  const data = await getJson<{ response?: { docs?: Doc[] } }>(
    `https://archive.org/advancedsearch.php?${params}`,
    'Internet Archive',
    signal,
  );
  return data.response?.docs?.[0];
}

/** Internet Archive audio with an explicit Creative Commons / public-domain licence. */
export const archiveProvider: CatalogProvider = {
  id: 'internet-archive',
  name: 'Internet Archive',
  terms: 'Only items with a Creative Commons or public-domain licence.',
  supportsDownload: true,
  isConfigured: () => true,

  async search(query, signal) {
    const clean = query.replace(/["()\\:]/g, ' ').trim();
    if (!clean) return [];
    const params = new URLSearchParams({
      q: `(${clean}) AND mediatype:audio AND licenseurl:*`,
      output: 'json',
      rows: '20',
    });
    for (const f of ['identifier', 'title', 'creator', 'licenseurl']) params.append('fl[]', f);
    const data = await getJson<{ response?: { docs?: Doc[] } }>(
      `https://archive.org/advancedsearch.php?${params}`,
      'Internet Archive',
      signal,
    );
    const out: CatalogTrack[] = [];
    for (const d of data.response?.docs ?? []) {
      const license = describeLicense(d.licenseurl);
      if (!license) continue;
      out.push({
        provider: 'internet-archive',
        providerTrackId: d.identifier,
        title: first(d.title) || d.identifier,
        artist: first(d.creator) || 'Unknown artist',
        album: null,
        artworkUrl: `https://archive.org/services/img/${encodeURIComponent(d.identifier)}`,
        duration: 0,
        externalUrl: `https://archive.org/details/${encodeURIComponent(d.identifier)}`,
        canStream: true,
        canDownload: true,
        license: { label: license.label, url: license.url },
      });
    }
    return out;
  },

  async getStreamUrl(id, signal) {
    return (await resolve(id, signal)).url;
  },
  getDownload: (id, signal) => resolve(id, signal),
};
