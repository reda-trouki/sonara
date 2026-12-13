import type { SQLiteDatabase } from 'expo-sqlite';
import { migration001 } from './001_initial';
import { migration002 } from './002_track_license';
import { migration003 } from './003_playlist_vinyl';

export interface Migration {
  /** Becomes PRAGMA user_version once applied. Must increase monotonically. */
  version: number;
  name: string;
  sql: string;
}

/** Append new migrations here. Never edit one that has shipped. */
export const migrations: readonly Migration[] = [
  { version: 1, name: 'initial', sql: migration001 },
  { version: 2, name: 'track_license', sql: migration002 },
  { version: 3, name: 'playlist_vinyl', sql: migration003 },
];

export const LATEST_VERSION = migrations[migrations.length - 1]?.version ?? 0;

export async function runMigrations(db: SQLiteDatabase): Promise<number> {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  let current = row?.user_version ?? 0;

  for (const migration of migrations) {
    if (migration.version <= current) continue;
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.execAsync(migration.sql);
      // PRAGMA does not accept bound params.
      await txn.execAsync(`PRAGMA user_version = ${migration.version};`);
    });
    current = migration.version;
  }
  return current;
}
