/** Playlists without a cover get a generated vinyl, seeded by their id. */
export const migration003 = `
UPDATE Playlist SET artworkUri = 'vinyl:' || id WHERE artworkUri IS NULL;
`;
