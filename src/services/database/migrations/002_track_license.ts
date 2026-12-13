/** Adds licence info for tracks that come from online catalogues. */
export const migration002 = `
ALTER TABLE Track ADD COLUMN licenseLabel TEXT;
ALTER TABLE Track ADD COLUMN licenseUrl TEXT;
`;
