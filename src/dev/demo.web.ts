import type { SQLiteDatabase } from 'expo-sqlite';

import { sembrarDatosDemo } from '@/dev/demoData';

/** Browser preview: a fresh web database gets demo history so screens aren't all empty states. */
export function sembrarDemo(db: SQLiteDatabase): Promise<void> {
  return sembrarDatosDemo(db);
}
