/**
 * An AudioProvider is a source that EXPLICITLY permits downloading and
 * offline playback of the audio it lists (public domain, Creative Commons,
 * or a licensed catalogue API). Nothing that streams under a
 * streaming-only licence (Spotify, YouTube, etc.) may implement this.
 */
export interface TrackQuery {
  title: string;
  artist: string;
  /** Seconds; used to rank candidates, not to filter. 0 when unknown. */
  duration: number;
}

export interface AuthorizedLicense {
  /** Short label shown in the UI, e.g. "CC BY 4.0" or "Public domain". */
  label: string;
  url: string | null;
}

export interface ProviderMatch {
  providerId: string;
  /** Provider-specific id of the item. */
  itemId: string;
  title: string;
  artist: string;
  /** 0..1, how closely it matches the requested track. */
  score: number;
  license: AuthorizedLicense;
}

export interface ResolvedDownload {
  url: string;
  /** File extension without dot. */
  extension: string;
  /** Size in bytes when the provider reports it, else null. */
  sizeBytes: number | null;
}

export interface AudioProvider {
  readonly id: string;
  readonly name: string;
  /** What makes this provider's audio downloadable, shown in Settings → About. */
  readonly licensing: string;
  search(query: TrackQuery, signal?: AbortSignal): Promise<ProviderMatch[]>;
  resolveDownload(match: ProviderMatch, signal?: AbortSignal): Promise<ResolvedDownload>;
}
