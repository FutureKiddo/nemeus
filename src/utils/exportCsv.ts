import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';

import { getAllSetsFlat } from '@/db/queries';

const CSV_HEADER = [
  'fecha',
  'ejercicio',
  'serie',
  'calentamiento',
  'drop_set',
  'peso_kg',
  'valor',
  'rpe',
  'completada',
  'descanso_seg',
  'nota',
];

// Wraps a field in quotes only when it actually needs escaping, so the common case (plain
// numbers, short words) stays readable if someone opens the raw file in a text editor too.
function csvField(value: string | number | null): string {
  if (value == null) return '';
  const text = String(value);
  if (/[",\n]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export async function generateSetsCsv(db: SQLiteDatabase): Promise<string> {
  const rows = await getAllSetsFlat(db);
  const lines = [CSV_HEADER.join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.date,
        r.exerciseName,
        r.setNumber,
        r.isWarmup ? '1' : '0',
        r.isDrop ? '1' : '0',
        r.weight ?? '',
        r.value ?? '',
        r.rpe ?? '',
        r.completed ? '1' : '0',
        r.restSeconds ?? '',
        r.note ?? '',
      ]
        .map(csvField)
        .join(',')
    );
  }
  // Leading BOM so Excel (which otherwise guesses the wrong encoding for accented exercise
  // names like "bíceps") opens this as UTF-8 instead of mangling them.
  return '﻿' + lines.join('\n');
}

export async function exportSetsCsv(db: SQLiteDatabase): Promise<void> {
  const csv = await generateSetsCsv(db);
  const file = new File(Paths.cache, 'nemeus_series.csv');
  file.create({ overwrite: true });
  file.write(csv);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', dialogTitle: 'Exportar series a CSV' });
  }
}
