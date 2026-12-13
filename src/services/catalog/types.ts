export type CatalogProviderId =
  | "audius"
  | "jamendo"
  | "internet-archive"
  | "spotify-downloader"
  | "youtube";

export interface CatalogLicense {
  label: string;
  url: string | null;
}

/** A track found in an online catalogue. Capabilities come from the provider's own flags. */
export interface CatalogTrack {
  provider: CatalogProviderId;
  providerTrackId: string;
  title: string;
  artist: string;
  album: string | null;
  artworkUrl: string | null;
  /** Seconds; 0 when the catalogue does not say. */
  duration: number;
  /** Canonical page for the track on the provider's site. */
  externalUrl: string;
  canStream: boolean;
  /** True only when the provider explicitly permits saving this track. */
  canDownload: boolean;
  license: CatalogLicense | null;
}

export interface CatalogDownload {
  url: string;
  extension: string;
  sizeBytes: number | null;
  license: CatalogLicense | null;
}

export interface CatalogProvider {
  id: CatalogProviderId;
  name: string;
  /** One line shown in Settings about what this source allows. */
  terms: string;
  /** Whether the provider can ever allow downloads (hides download UI when false). */
  supportsDownload: boolean;
  isConfigured(): boolean;
  /** Why isConfigured() is false, shown to the user. */
  setupHint?: string;
  search(query: string, signal?: AbortSignal): Promise<CatalogTrack[]>;
  /** Fresh stream URL. Never cached: these can expire. */
  getStreamUrl(providerTrackId: string, signal?: AbortSignal): Promise<string>;
  /** Throws a user-readable error when the provider does not allow this download. */
  getDownload?(
    providerTrackId: string,
    signal?: AbortSignal,
  ): Promise<CatalogDownload>;
}

export class CatalogError extends Error {
  constructor(
    message: string,
    readonly kind:
      | "not-allowed"
      | "not-found"
      | "network"
      | "invalid-input"
      | "server" = "server",
  ) {
    super(message);
    this.name = "CatalogError";
  }
}
