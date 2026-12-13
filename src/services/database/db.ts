import * as SQLite from 'expo-sqlite';
import { runMigrations } from './migrations';

const DB_NAME = 'sonara.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/** Opens the database once and applies pending migrations before first use. */
export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await runMigrations(db);
      return db;
    })().catch((error: unknown) => {
      // Allow a retry on next call instead of caching a rejected promise.
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

/** Call once at startup so the first screen does not pay for migrations. */
export async function initDatabase(): Promise<void> {
  await getDb();
}
