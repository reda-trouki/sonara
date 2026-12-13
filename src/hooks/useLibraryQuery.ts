import { useCallback, useEffect, useRef, useState } from 'react';
import { useLibraryStore } from '@/stores/libraryStore';

export interface QueryState<T> {
  data: T | undefined;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

/**
 * Runs an async database read and re-runs it when the library changes
 * (any write that calls bumpLibrary) or when `deps` change.
 * Keeps previous data while refetching so lists never flash empty.
 */
export function useLibraryQuery<T>(fetcher: () => Promise<T>, deps: readonly unknown[] = []): QueryState<T> {
  const version = useLibraryStore((s) => s.version);
  const [data, setData] = useState<T | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState(0);
  const latest = useRef(0);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;

  useEffect(() => {
    const run = ++latest.current;
    setError(null);
    fetcherRef
      .current()
      .then((result) => {
        if (run === latest.current) {
          setData(result);
          setLoading(false);
        }
      })
      .catch((e: unknown) => {
        if (run === latest.current) {
          setError(e instanceof Error ? e.message : 'Could not load your library.');
          setLoading(false);
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, manual, ...deps]);

  const refetch = useCallback(() => setManual((n) => n + 1), []);
  return { data, loading, error, refetch };
}
