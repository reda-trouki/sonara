import { create } from 'zustand';

/** Bumped after any database write so subscribed queries refetch. */
export const useLibraryStore = create<{ version: number }>(() => ({ version: 0 }));
export const bumpLibrary = () => useLibraryStore.setState((s) => ({ version: s.version + 1 }));
