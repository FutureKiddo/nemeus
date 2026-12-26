import type { SQLiteDatabase } from 'expo-sqlite';

/** Demo data only exists in the browser preview (see demo.web.ts); on the phone this does nothing. */
export async function sembrarDemo(_db: SQLiteDatabase): Promise<void> {}
