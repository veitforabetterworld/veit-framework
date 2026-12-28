import type { OfflineStore } from './store';

/** The part of `expo-sqlite`'s `SQLiteDatabase` used here. */
export type SqliteDatabase = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: string[]): Promise<unknown>;
  getFirstAsync<T>(sql: string, params: string[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: string[]): Promise<T[]>;
};

/** Store in a SQLite database; `open` is called once, on first use. */
export function createSqliteStore(open: () => Promise<SqliteDatabase>): OfflineStore {
  let opened: Promise<SqliteDatabase> | null = null;
  const db = () => {
    opened ??= open().then(async (database) => {
      await database.execAsync('PRAGMA journal_mode = WAL; CREATE TABLE IF NOT EXISTS items (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL) WITHOUT ROWID;');
      return database;
    });
    opened.catch(() => {
      opened = null;
    });
    return opened;
  };
  return {
    get: async (key) => (await (await db()).getFirstAsync<{ value: string }>('SELECT value FROM items WHERE key = ?', [key]))?.value ?? null,
    set: async (key, value) => void (await (await db()).runAsync('INSERT INTO items (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', [key, value])),
    delete: async (key) => void (await (await db()).runAsync('DELETE FROM items WHERE key = ?', [key])),
    keys: async (prefix = '') =>
      (await (await db()).getAllAsync<{ key: string }>('SELECT key FROM items WHERE substr(key, 1, length(?1)) = ?1', [prefix])).map((row) => row.key),
    clear: async () => (await db()).execAsync('DELETE FROM items;'),
  };
}
