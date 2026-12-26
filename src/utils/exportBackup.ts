import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';

import { todayISO } from '@/utils/dates';
import { removeDatabaseFiles, snapshotDatabase } from '@/utils/dbSnapshot';

const SNAPSHOT_NAME = 'copia_manual_tmp.db';

/**
 * Shares a real copy of the live SQLite database — the actual data, not just the PDF/CSV
 * summaries, so a restore (manual for now; see queries.ts/database.ts for the schema this file
 * matches) brings back everything, not just what fit into a report. The copy is a SQLite snapshot
 * (see dbSnapshot.ts), so recent writes still in the -wal file are included too.
 */
export async function exportDatabaseBackup(db: SQLiteDatabase): Promise<void> {
  const destFile = new File(Paths.cache, `nemeus_copia_${todayISO()}.db`);
  if (destFile.exists) destFile.delete();
  try {
    // A snapshot through SQLite's backup API: safe even while the app is writing.
    await (await snapshotDatabase(db, SNAPSHOT_NAME)).copy(destFile);
  } finally {
    removeDatabaseFiles(SNAPSHOT_NAME);
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(destFile.uri, {
      mimeType: 'application/octet-stream',
      dialogTitle: 'Guardar copia de seguridad',
    });
  }
}
