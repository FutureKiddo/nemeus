import * as DocumentPicker from 'expo-document-picker';
import { File, FileMode } from 'expo-file-system';
import { backupDatabaseAsync, openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';

import { migrateDbIfNeeded } from '@/db/database';
import { removeDatabaseFiles, sqliteFileUri } from '@/utils/dbSnapshot';
import { revisarZip, ZIP_MANIFIESTO, type ZipRevisado } from '@/utils/exportarTodoCore';
import { photoUri } from '@/utils/progressPhotos';
import { crc32, leerIndiceZip, pareceZip, ZipNoValido, type EntradaZip } from '@/utils/zipCore';

// Restoring a copy made with "Copia de seguridad completa" (exportBackup.ts): the picked file is
// checked first, then copied over the live database with SQLite's own backup API — page by page,
// inside SQLite, so the open connection the whole app uses stays valid and nothing needs to be
// closed or reopened. Older backups are brought up to the current schema right after.
// The .zip of «Exportar todo» (exportarTodo.ts) is taken too: its database goes the same way, and
// its progress photos are copied into the app's folder once the data is in.

const TEMP_NAME = 'restaurar_tmp.db';
/** The data as it was right before the last restore, in case the wrong file was picked. */
export const BEFORE_RESTORE_NAME = 'antes_de_restaurar.db';

export interface BackupPreview {
  workouts: number;
  completed: number;
  lastDate: string | null;
  firstDate: string | null;
  bodyWeights: number;
  /** Progress photos that come with it (only a .zip of «Exportar todo» carries them). */
  photos: number;
}

/** The picked .zip and the photos in it, kept from pickBackupFile until applyPickedBackup. */
let fotosPendientes: { zip: File; fotos: ZipRevisado['fotos'] } | null = null;

function leerTrozo(archivo: File, desde: number, largo: number): Uint8Array {
  const h = archivo.open(FileMode.ReadOnly);
  try {
    h.offset = desde;
    return h.readBytes(largo);
  } finally {
    h.close();
  }
}

/** One entry's bytes, refused if they don't match the CRC written when it was exported. */
function leerEntrada(zip: File, entrada: EntradaZip): Uint8Array {
  const bytes = leerTrozo(zip, entrada.inicio, entrada.tamaño);
  if (bytes.length !== entrada.tamaño || crc32(bytes) !== entrada.crc) {
    throw new ZipNoValido(`«${entrada.nombre}» está dañado dentro del .zip.`);
  }
  return bytes;
}

/** Takes the database out of a «Exportar todo» .zip into TEMP_NAME; gives its photos, or the reason it can't. */
function sacarDelZip(zip: File): { fotos: ZipRevisado['fotos'] } | { error: string } {
  try {
    const tamaño = zip.size ?? 0;
    const entradas = leerIndiceZip(tamaño, (desde, largo) => leerTrozo(zip, desde, largo));
    const manifiesto = entradas.find((e) => e.nombre === ZIP_MANIFIESTO);
    const revisado = revisarZip(entradas, manifiesto ? new TextDecoder().decode(leerEntrada(zip, manifiesto)) : null);
    if ('error' in revisado) return revisado;
    new File(sqliteFileUri(TEMP_NAME)).write(leerEntrada(zip, revisado.datos));
    return { fotos: revisado.fotos };
  } catch (err) {
    if (err instanceof ZipNoValido) return { error: err.message };
    throw err;
  }
}

export type PickResult =
  | { status: 'cancelado' }
  | { status: 'invalido'; reason: string }
  | { status: 'ok'; preview: BackupPreview };

/** Lets the user pick a backup file and checks it's really one of this app's databases. */
export async function pickBackupFile(): Promise<PickResult> {
  const result = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (result.canceled || !result.assets?.[0]) return { status: 'cancelado' };

  removeDatabaseFiles(TEMP_NAME);
  fotosPendientes = null;
  const picked = new File(result.assets[0].uri);
  let fotos: ZipRevisado['fotos'] = [];
  if (pareceZip(leerTrozo(picked, 0, 4))) {
    const sacado = sacarDelZip(picked);
    if ('error' in sacado) return { status: 'invalido', reason: sacado.error };
    fotos = sacado.fotos;
  } else {
    await picked.copy(new File(sqliteFileUri(TEMP_NAME)));
  }

  let source: SQLiteDatabase | null = null;
  try {
    source = await openDatabaseAsync(TEMP_NAME, { useNewConnection: true });
    const check = await source.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check');
    if (check?.quick_check !== 'ok') return { status: 'invalido', reason: 'El archivo está dañado.' };
    const tables = await source.getAllAsync<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table'");
    const names = new Set(tables.map((t) => t.name));
    for (const required of ['workouts', 'exercises', 'routine_days', 'sets']) {
      if (!names.has(required)) {
        return { status: 'invalido', reason: 'Ese archivo no es una copia de seguridad de Nemeus.' };
      }
    }
    const stats = await source.getFirstAsync<{ n: number; done: number; first: string | null; last: string | null }>(
      "SELECT COUNT(*) as n, SUM(status = 'completed') as done, MIN(date) as first, MAX(date) as last FROM workouts"
    );
    if (fotos.length) fotosPendientes = { zip: picked, fotos };
    const weights = names.has('body_weight')
      ? await source.getFirstAsync<{ n: number }>('SELECT COUNT(*) as n FROM body_weight')
      : { n: 0 };
    return {
      status: 'ok',
      preview: {
        workouts: stats?.n ?? 0,
        completed: stats?.done ?? 0,
        firstDate: stats?.first ?? null,
        lastDate: stats?.last ?? null,
        bodyWeights: weights?.n ?? 0,
        photos: fotos.length,
      },
    };
  } catch (err) {
    console.warn('Backup check failed', err);
    return { status: 'invalido', reason: 'No se ha podido leer el archivo. ¿Es una copia de seguridad (.db) de esta app?' };
  } finally {
    await source?.closeAsync().catch(() => {});
  }
}

/**
 * Replaces all current data with the picked backup (call pickBackupFile first). A copy of what's
 * being replaced is kept as BEFORE_RESTORE_NAME first. Gives how many photos of a .zip could not
 * be copied (0 for a plain .db).
 */
export async function applyPickedBackup(db: SQLiteDatabase): Promise<number> {
  const source = await openDatabaseAsync(TEMP_NAME, { useNewConnection: true });
  try {
    removeDatabaseFiles(BEFORE_RESTORE_NAME);
    const safety = await openDatabaseAsync(BEFORE_RESTORE_NAME, { useNewConnection: true });
    try {
      await backupDatabaseAsync({ sourceDatabase: db, sourceDatabaseName: 'main', destDatabase: safety, destDatabaseName: 'main' });
    } finally {
      await safety.closeAsync().catch(() => {});
    }

    await backupDatabaseAsync({ sourceDatabase: source, sourceDatabaseName: 'main', destDatabase: db, destDatabaseName: 'main' });
  } finally {
    await source.closeAsync().catch(() => {});
    removeDatabaseFiles(TEMP_NAME);
  }
  // A backup from an older version of the app gets the newer tables/columns added now.
  await migrateDbIfNeeded(db);

  const pendientes = fotosPendientes;
  fotosPendientes = null;
  let fallidas = 0;
  for (const { nombre, entrada } of pendientes?.fotos ?? []) {
    try {
      const destino = new File(photoUri(nombre));
      if (destino.exists) destino.delete();
      destino.write(leerEntrada(pendientes!.zip, entrada));
    } catch (err) {
      console.warn('Could not restore a progress photo', nombre, err);
      fallidas++;
    }
  }
  return fallidas;
}
