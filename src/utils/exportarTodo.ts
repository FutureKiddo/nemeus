import { File, FileMode, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';

import { versionApp } from '@/utils/appInfo';
import { todayISO } from '@/utils/dates';
import { removeDatabaseFiles, snapshotDatabase } from '@/utils/dbSnapshot';
import { crearManifiesto, nombreFotoValido, ZIP_DATOS, ZIP_FOTOS, ZIP_MANIFIESTO } from '@/utils/exportarTodoCore';
import { photoUri } from '@/utils/progressPhotos';
import { EscritorZip } from '@/utils/zipCore';

const SNAPSHOT_NAME = 'exportar_todo_tmp.db';

/**
 * «Exportar todo»: the database AND the progress photos in one .zip (the plain backup is only the
 * .db, and the photos are files beside it). "Restaurar una copia" takes this .zip too. It is also
 * the way to move to the new Nemeus when the in-app move can't be used. Written entry by entry, so
 * only one photo is in memory at a time.
 */
export async function exportarTodo(db: SQLiteDatabase): Promise<void> {
  const destino = new File(Paths.cache, `nemeus_todo_${todayISO()}.zip`);
  if (destino.exists) destino.delete();

  const filas = await db.getAllAsync<{ file_name: string }>('SELECT DISTINCT file_name FROM progress_photos');
  const hechos = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM workouts WHERE status = 'completed'");

  const escritor = new EscritorZip();
  destino.create();
  const salida = destino.open(FileMode.WriteOnly);
  const fotos: { nombre: string; bytes: number }[] = [];
  try {
    const copia = await snapshotDatabase(db, SNAPSHOT_NAME);
    for (const trozo of escritor.añadir(ZIP_DATOS, await copia.bytes())) salida.writeBytes(trozo);
    removeDatabaseFiles(SNAPSHOT_NAME);

    for (const { file_name: nombre } of filas) {
      if (!nombreFotoValido(nombre)) continue;
      const foto = new File(photoUri(nombre));
      if (!foto.exists) continue; // a row whose file was already gone: nothing to carry
      const bytes = await foto.bytes();
      for (const trozo of escritor.añadir(ZIP_FOTOS + nombre, bytes)) salida.writeBytes(trozo);
      fotos.push({ nombre, bytes: bytes.length });
    }

    const manifiesto = crearManifiesto({
      version: versionApp(),
      creado: new Date().toISOString(),
      entrenos: hechos?.n ?? 0,
      fotos,
    });
    for (const trozo of escritor.añadir(ZIP_MANIFIESTO, new TextEncoder().encode(JSON.stringify(manifiesto, null, 1)))) {
      salida.writeBytes(trozo);
    }
    salida.writeBytes(escritor.cerrar());
  } catch (err) {
    salida.close();
    if (destino.exists) destino.delete();
    throw err;
  } finally {
    removeDatabaseFiles(SNAPSHOT_NAME);
  }
  salida.close();

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(destino.uri, {
      mimeType: 'application/zip',
      dialogTitle: 'Guardar todo (datos y fotos)',
    });
  }
}
