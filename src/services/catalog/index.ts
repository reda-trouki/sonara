import { archiveProvider } from './archive';
import { audiusProvider } from './audius';
import { jamendoProvider } from './jamendo';
import { spotifyDownloaderProvider } from './spotify';
import { type CatalogProvider, type CatalogProviderId, type CatalogTrack, CatalogError } from './types';
import { youtubeProvider } from './youtube';

export * from './types';

export const catalogProviders: readonly CatalogProvider[] = [audiusProvider, jamendoProvider, archiveProvider, spotifyDownloaderProvider, youtubeProvider];

export function getCatalogProvider(id: string): CatalogProvider | undefined {
  return catalogProviders.find((p) => p.id === id);
}

/** Library tracks from catalogues carry externalId = "<provider>:<id>". */
export function parseCatalogId(externalId: string | null | undefined): { provider: CatalogProvider; id: string } | null {
  if (!externalId) return null;
  const i = externalId.indexOf(':');
  if (i < 0) return null;
  const provider = getCatalogProvider(externalId.slice(0, i));
  const id = externalId.slice(i + 1);
  return provider && id ? { provider, id } : null;
}

export const catalogExternalId = (provider: CatalogProviderId, id: string) => `${provider}:${id}`;

export interface CatalogSearchResult {
  tracks: CatalogTrack[];
  /** Providers that failed or are not set up, with a reason for the UI. */
  problems: { provider: string; message: string; notConfigured: boolean }[];
}

/** Searches every configured provider in parallel; one failing never hides the others. */
export async function searchCatalog(query: string, signal?: AbortSignal): Promise<CatalogSearchResult> {
  const active = catalogProviders.filter((p) => p.isConfigured());
  const settled = await Promise.allSettled(active.map((p) => p.search(query, signal)));
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');

  const problems: CatalogSearchResult['problems'] = catalogProviders
    .filter((p) => !p.isConfigured())
    .map((p) => ({ provider: p.name, message: p.setupHint ?? 'Not set up.', notConfigured: true }));
  const lists: CatalogTrack[][] = [];
  settled.forEach((r, i) => {
    const p = active[i];
    if (!p) return;
    if (r.status === 'fulfilled') lists.push(r.value);
    else {
      problems.push({
        provider: p.name,
        message: r.reason instanceof CatalogError ? r.reason.message : `${p.name} is unavailable right now.`,
        notConfigured: false,
      });
    }
  });

  // Interleave so no single source floods the top of the list.
  const tracks: CatalogTrack[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) {
    for (const l of lists) {
      const t = l[i];
      if (t) tracks.push(t);
    }
  }
  return { tracks, problems };
}

export async function resolveStreamUrl(externalId: string | null, signal?: AbortSignal): Promise<string> {
  const parsed = parseCatalogId(externalId);
  if (!parsed) throw new CatalogError('This track has no online source.', 'not-found');
  return parsed.provider.getStreamUrl(parsed.id, signal);
}
