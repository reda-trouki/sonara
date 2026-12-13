import type { AudioProvider, ProviderMatch, ResolvedDownload, TrackQuery } from './types';
import { scoreMatch } from './matching';

const SEARCH = 'https://archive.org/advancedsearch.php';
const META = 'https://archive.org/metadata';
const DOWNLOAD = 'https://archive.org/download';

interface SearchDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  licenseurl?: string;
}

interface MetaFile {
  name: string;
  format?: string;
  size?: string;
}

const first = (v: string | string[] | undefined): string => (Array.isArray(v) ? (v[0] ?? '') : (v ?? ''));

/** Only licences that clearly allow copying/redistribution are accepted. */
export function describeLicense(url: string | undefined): { label: string; url: string } | null {
  if (!url) return null;
  const u = url.toLowerCase();
  if (u.includes('publicdomain/zero') || u.includes('publicdomain/mark')) {
    return { label: 'Public domain', url };
  }
  const cc = u.match(/creativecommons\.org\/licenses\/([a-z-]+)\/([0-9.]+)/);
  if (cc?.[1] && cc[2]) {
    // "nd" and "nc" still permit personal download and listening; sharing is not what we do.
    return { label: `CC ${cc[1].toUpperCase()} ${cc[2]}`, url };
  }
  return null;
}

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Internet Archive responded ${res.status}`);
  return (await res.json()) as T;
}

/**
 * Internet Archive audio items that carry an explicit Creative Commons or
 * public-domain licence URL. Items without one are ignored, never assumed free.
 */
export const internetArchiveProvider: AudioProvider = {
  id: 'internet-archive',
  name: 'Internet Archive',
  licensing: 'Only items with a Creative Commons or public-domain licence are offered.',

  async search(query: TrackQuery, signal?: AbortSignal): Promise<ProviderMatch[]> {
    const clean = (s: string) => s.replace(/["()\\]/g, ' ').trim();
    const q = `title:("${clean(query.title)}") AND creator:("${clean(query.artist)}") AND mediatype:audio AND licenseurl:*`;
    const params = new URLSearchParams({ q, output: 'json', rows: '8' });
    for (const f of ['identifier', 'title', 'creator', 'licenseurl']) params.append('fl[]', f);

    const data = await getJson<{ response?: { docs?: SearchDoc[] } }>(`${SEARCH}?${params}`, signal);
    const matches: ProviderMatch[] = [];
    for (const doc of data.response?.docs ?? []) {
      const license = describeLicense(doc.licenseurl);
      if (!license) continue;
      const title = first(doc.title);
      const artist = first(doc.creator);
      const score = scoreMatch(query, { title, artist, duration: 0 });
      matches.push({
        providerId: 'internet-archive',
        itemId: doc.identifier,
        title,
        artist,
        score,
        license,
      });
    }
    return matches.sort((a, b) => b.score - a.score);
  },

  async resolveDownload(match: ProviderMatch, signal?: AbortSignal): Promise<ResolvedDownload> {
    const meta = await getJson<{ files?: MetaFile[] }>(`${META}/${encodeURIComponent(match.itemId)}`, signal);
    const files = meta.files ?? [];
    const rank = (f: MetaFile) => {
      const fmt = (f.format ?? '').toLowerCase();
      if (fmt.includes('vbr mp3') || fmt === 'mp3' || fmt.includes('128kbps mp3')) return 0;
      if (fmt.includes('mp3')) return 1;
      if (fmt.includes('ogg')) return 2;
      return 9;
    };
    const best = files.filter((f) => rank(f) < 9).sort((a, b) => rank(a) - rank(b))[0];
    if (!best) throw new Error('This item has no downloadable audio file.');
    const ext = best.name.match(/\.([A-Za-z0-9]{2,4})$/)?.[1]?.toLowerCase() ?? 'mp3';
    return {
      url: `${DOWNLOAD}/${encodeURIComponent(match.itemId)}/${best.name.split('/').map(encodeURIComponent).join('/')}`,
      extension: ext,
      sizeBytes: best.size ? Number(best.size) : null,
    };
  },
};
