import { catalogExternalId, type CatalogTrack } from '@/services/catalog';
import { saveTrack } from '@/services/database/trackRepository';
import { bumpLibrary } from '@/stores/libraryStore';
import type { Track } from '@/types';

/** Adds an online track to the library (metadata + licence only, no audio yet). Safe to repeat. */
export async function saveCatalogTrack(t: CatalogTrack): Promise<Track> {
  const track = await saveTrack({
    title: t.title,
    artist: t.artist,
    album: t.album,
    artworkUri: t.artworkUrl,
    duration: t.duration,
    source: 'online',
    downloadStatus: 'none',
    externalId: catalogExternalId(t.provider, t.providerTrackId),
    licenseLabel: t.license?.label ?? null,
    licenseUrl: t.license?.url ?? null,
  });
  bumpLibrary();
  return track;
}
