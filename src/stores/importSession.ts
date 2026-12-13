import { create } from 'zustand';
import type { ImportedCollection } from '@/services/spotify/types';

/** Holds the fetched collection between the import and preview screens. */
export const useImportSession = create<{ collection: ImportedCollection | null }>(() => ({
  collection: null,
}));
