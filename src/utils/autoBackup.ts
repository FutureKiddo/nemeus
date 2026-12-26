import { Directory, File } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import { Platform } from 'react-native';

import { getSetting, setSetting } from '@/db/queries';
import { daysBetweenISO, todayISO } from '@/utils/dates';
import { removeDatabaseFiles, snapshotDatabase } from '@/utils/dbSnapshot';
import { PREFIJO_COPIA_AUTOMATICA, esCopiaAutomatica } from '@/utils/puenteCore';

// Weekly automatic backup, free and without accounts: the user picks a folder on the phone once
// (Android's folder picker; it can be a folder that Google Drive/OneDrive/Samsung Cloud syncs), and
// the app drops a copy of the database there every 7 days. Only the newest KEEP copies are kept.

const FOLDER_KEY = 'autoBackupFolder';
const LAST_KEY = 'autoBackupLast';
const EVERY_DAYS = 7;
const KEEP = 4;

export interface AutoBackupStatus {
  folderUri: string | null;
  /** Human folder name ("GymTracker"), from the end of the SAF uri. */
  folderName: string | null;
  lastDate: string | null;
}

export async function getAutoBackupStatus(db: SQLiteDatabase): Promise<AutoBackupStatus> {
  const folderUri = await getSetting(db, FOLDER_KEY);
  const lastDate = await getSetting(db, LAST_KEY);
  return { folderUri: folderUri || null, folderName: folderUri ? folderLabel(folderUri) : null, lastDate: lastDate || null };
}

function folderLabel(uri: string): string {
  const decoded = decodeURIComponent(uri);
  const tail = decoded.split(/[/:]/).filter(Boolean).pop();
  return tail ?? decoded;
}

/** Lets the user choose the folder and makes the first copy right away. */
export async function chooseAutoBackupFolder(db: SQLiteDatabase): Promise<'ok' | 'cancelado'> {
  let dir: Directory;
  try {
    dir = await Directory.pickDirectoryAsync();
  } catch {
    return 'cancelado';
  }
  if (!dir?.uri) return 'cancelado';
  await setSetting(db, FOLDER_KEY, dir.uri);
  await writeBackup(db, dir);
  return 'ok';
}

export async function disableAutoBackup(db: SQLiteDatabase): Promise<void> {
  await setSetting(db, FOLDER_KEY, '');
}

/** Makes a copy now in the chosen folder. */
export async function runAutoBackupNow(db: SQLiteDatabase): Promise<void> {
  const folderUri = await getSetting(db, FOLDER_KEY);
  if (!folderUri) throw new Error('No hay carpeta elegida');
  await writeBackup(db, new Directory(folderUri));
}

/** At launch: makes the weekly copy if it's due. Never throws, never blocks the app. */
export async function autoBackupIfDue(db: SQLiteDatabase): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const folderUri = await getSetting(db, FOLDER_KEY);
    if (!folderUri) return;
    const last = await getSetting(db, LAST_KEY);
    if (last && daysBetweenISO(last, todayISO()) < EVERY_DAYS) return;
    await writeBackup(db, new Directory(folderUri));
  } catch (err) {
    // A folder that was deleted or whose permission was revoked: Ajustes shows the last date,
    // so the user can see it stopped and pick the folder again.
    console.warn('Automatic backup failed', err);
  }
}

const SNAPSHOT_NAME = 'copia_auto_tmp.db';

async function writeBackup(db: SQLiteDatabase, dir: Directory): Promise<void> {
  let bytes: Uint8Array;
  try {
    bytes = await (await snapshotDatabase(db, SNAPSHOT_NAME)).bytes();
  } finally {
    removeDatabaseFiles(SNAPSHOT_NAME);
  }
  const name = `${PREFIJO_COPIA_AUTOMATICA}${todayISO()}.db`;

  const existing = dir.list().filter((item): item is File => item instanceof File);
  for (const f of existing) if (f.name === name) f.delete();
  const out = dir.createFile(name, 'application/octet-stream');
  out.write(bytes);

  // Only our own automatic copies are ever deleted, oldest first (also the ones from before the
  // rename, gymtracker_auto_…: sorted by their date, not by name, so both kinds mix right).
  const fecha = (nombre: string) => nombre.replace(/^[a-z]+_auto_/, '');
  const ours = dir
    .list()
    .filter((item): item is File => item instanceof File && esCopiaAutomatica(item.name))
    .sort((a, b) => fecha(b.name).localeCompare(fecha(a.name)));
  for (const old of ours.slice(KEEP)) old.delete();

  await setSetting(db, LAST_KEY, todayISO());
}
