export const migration001 = `
CREATE TABLE IF NOT EXISTS Artist (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  artworkUri TEXT
);

CREATE TABLE IF NOT EXISTS Album (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  artistId TEXT REFERENCES Artist(id) ON DELETE SET NULL,
  artworkUri TEXT,
  releaseDate TEXT
);

CREATE TABLE IF NOT EXISTS Track (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  album TEXT,
  artistId TEXT REFERENCES Artist(id) ON DELETE SET NULL,
  albumId TEXT REFERENCES Album(id) ON DELETE SET NULL,
  artworkUri TEXT,
  duration REAL NOT NULL DEFAULT 0,
  localFilePath TEXT,
  source TEXT NOT NULL,
  downloadStatus TEXT NOT NULL DEFAULT 'none',
  isFavorite INTEGER NOT NULL DEFAULT 0,
  externalId TEXT,
  createdAt INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_track_artistId ON Track(artistId);
CREATE INDEX IF NOT EXISTS idx_track_albumId ON Track(albumId);
CREATE INDEX IF NOT EXISTS idx_track_status ON Track(downloadStatus);
CREATE INDEX IF NOT EXISTS idx_track_externalId ON Track(externalId);

CREATE TABLE IF NOT EXISTS Playlist (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  artworkUri TEXT,
  description TEXT,
  source TEXT NOT NULL DEFAULT 'local',
  externalId TEXT,
  createdAt INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS PlaylistTrack (
  playlistId TEXT NOT NULL REFERENCES Playlist(id) ON DELETE CASCADE,
  trackId TEXT NOT NULL REFERENCES Track(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  PRIMARY KEY (playlistId, trackId)
);

CREATE INDEX IF NOT EXISTS idx_playlisttrack_order ON PlaylistTrack(playlistId, position);

CREATE TABLE IF NOT EXISTS PlaybackHistory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trackId TEXT NOT NULL REFERENCES Track(id) ON DELETE CASCADE,
  playedAt INTEGER NOT NULL,
  playbackPosition REAL NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_history_playedAt ON PlaybackHistory(playedAt DESC);
`;
