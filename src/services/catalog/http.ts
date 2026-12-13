import { CatalogError } from './types';

/** JSON GET with timeout-friendly errors that read well in the UI. */
export async function getJson<T>(url: string, name: string, signal?: AbortSignal): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new CatalogError(`Couldn’t reach ${name}. Check your connection.`, 'network');
  }
  if (res.status === 429) throw new CatalogError(`${name} is busy. Try again in a moment.`, 'server');
  if (!res.ok) throw new CatalogError(`${name} responded with an error (${res.status}).`, 'server');
  try {
    return (await res.json()) as T;
  } catch {
    throw new CatalogError(`${name} sent an unreadable response.`, 'server');
  }
}
