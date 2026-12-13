import { internetArchiveProvider } from './internetArchive';
import { MIN_ACCEPTABLE_SCORE } from './matching';
import type { AudioProvider, ProviderMatch, TrackQuery } from './types';

/**
 * Register providers here. Each one must explicitly permit download and
 * offline playback of what it returns (see AudioProvider docs).
 */
export const providers: readonly AudioProvider[] = [internetArchiveProvider];

export type Availability =
  | { status: 'available'; match: ProviderMatch; provider: AudioProvider }
  | { status: 'unavailable'; reason: string }
  | { status: 'error'; reason: string };

/** Looks for one authorized, sufficiently close match across all providers. */
export async function findAuthorizedSource(
  query: TrackQuery,
  signal?: AbortSignal,
): Promise<Availability> {
  let failures = 0;
  let best: { match: ProviderMatch; provider: AudioProvider } | null = null;

  for (const provider of providers) {
    try {
      const results = await provider.search(query, signal);
      const top = results[0];
      if (top && top.score >= MIN_ACCEPTABLE_SCORE && (!best || top.score > best.match.score)) {
        best = { match: top, provider };
      }
    } catch (e) {
      if (signal?.aborted) throw e;
      failures += 1;
    }
  }

  if (best) return { status: 'available', ...best };
  if (failures === providers.length && providers.length > 0) {
    return { status: 'error', reason: 'Could not reach the download providers. Check your connection.' };
  }
  return {
    status: 'unavailable',
    reason: 'No source that allows downloading was found. You can import your own copy from Files.',
  };
}
