import { File } from 'expo-file-system';
import { backupDatabaseAsync, defaultDatabaseDirectory, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

/** file:// URI of a database file in SQLite's own folder. */
export function sqliteFileUri(name: string): string {
  const dir = String(defaultDatabaseDirectory).replace(/\/+$/, '');
  return dir.startsWith('file://') ? `${dir}/${name}` : `file://${dir}/${name}`;
}

/** Deletes a database and its side files (-wal, -shm, -journal) if they exist. */
export function removeDatabaseFiles(name: string) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try {
      const f = new File(sqliteFileUri(name + suffix));
      if (f.exists) f.delete();
    } catch {
      // Not there — nothing to clean.
    }
  }
}

/**
 * A consistent, self-contained copy of the live database as a single file, made with SQLite's own
 * backup API. Unlike copying the file after `wal_checkpoint(TRUNCATE)`, this works while the app is
 * using the database (the checkpoint failed with "database table is locked" mid-workout). The
 * caller removes it with removeDatabaseFiles(name) when done.
 */
export async function snapshotDatabase(db: SQLiteDatabase, name: string): Promise<File> {
  removeDatabaseFiles(name);
  const copy = await openDatabaseAsync(name, { useNewConnection: true });
  try {
    await backupDatabaseAsync({ sourceDatabase: db, sourceDatabaseName: 'main', destDatabase: copy, destDatabaseName: 'main' });
    // One file, no -wal beside it: what gets shared or copied elsewhere is complete on its own.
    await copy.execAsync('PRAGMA journal_mode = DELETE');
  } finally {
    await copy.closeAsync().catch(() => {});
  }
  return new File(sqliteFileUri(name));
}
