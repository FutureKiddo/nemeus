import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import type { SQLiteDatabase } from 'expo-sqlite';
import * as Sharing from 'expo-sharing';

import {
  getAllWorkouts,
  getCardioSession,
  getRoutineForDate,
  getWorkoutSummaryExercises,
  listBodyMeasurements,
  listBodyWeights,
} from '@/db/queries';
import type { Weekday, Workout } from '@/db/types';
import { hasWeight } from '@/constants/bodyweight';
import { formatHumanWithWeekday, todayISO } from '@/utils/dates';
import { computeStreaks } from '@/utils/streaks';

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

const STATUS_LABEL: Record<string, string> = {
  completed: 'Completado',
  in_progress: 'En progreso',
  descanso: 'Descanso',
  enfermedad: 'Enfermedad',
  viaje: 'Viaje',
  personal: 'Motivo personal',
};

async function buildWorkoutSection(db: SQLiteDatabase, w: Workout): Promise<string> {
  const routine = await getRoutineForDate(db, w.date);
  const dayTitle = routine?.day.title ?? 'Día libre';
  const exercises = await getWorkoutSummaryExercises(db, w.id);
  const cardio = routine?.day.cardioType ? await getCardioSession(db, w.id) : null;

  const exerciseRows = exercises
    .map((ex) => {
      const setsText = ex.completedSets
        .map((s) => {
          const weight = hasWeight(s.weight) ? `${s.weight}kg` : '';
          const value = s.value != null ? (weight ? `×${s.value}` : `${s.value}`) : '';
          const rpe = s.rpe ? ` (${s.rpe.replace('_', ' ')})` : '';
          return `${weight}${value}${rpe}`.trim() || '—';
        })
        .join(', ');
      return `<tr><td>${escapeHtml(ex.exerciseName)}</td><td>${escapeHtml(setsText)}</td></tr>`;
    })
    .join('');

  const cardioLine = cardio
    ? `<p class="muted">Cardio: ${cardio.durationMinutes ?? '–'} min${cardio.intervalsCompleted ? `, ${cardio.intervalsCompleted} intervalos` : ''}${cardio.completed ? ' (hecho)' : ''}</p>`
    : '';

  const notesLine = w.notes ? `<p class="muted">Notas: ${escapeHtml(w.notes)}</p>` : '';

  return `
    <div class="workout">
      <h3>${formatHumanWithWeekday(w.date)} — ${escapeHtml(dayTitle)}
        <span class="status">${STATUS_LABEL[w.status] ?? w.status}</span>
      </h3>
      ${cardioLine}
      ${exerciseRows ? `<table><thead><tr><th>Ejercicio</th><th>Series (peso × reps)</th></tr></thead><tbody>${exerciseRows}</tbody></table>` : '<p class="muted">Sin series registradas.</p>'}
      ${notesLine}
    </div>`;
}

export async function generateDataReportHtml(db: SQLiteDatabase): Promise<string> {
  const [allWorkouts, bodyWeights, bodyMeasurements] = await Promise.all([
    getAllWorkouts(db),
    listBodyWeights(db, 500),
    listBodyMeasurements(db, 500),
  ]);

  const streaks = computeStreaks(allWorkouts);
  const completedWorkouts = allWorkouts.filter((w) => w.status === 'completed');
  const sortedDesc = [...completedWorkouts].sort((a, b) => b.date.localeCompare(a.date));

  const workoutSections = await Promise.all(sortedDesc.map((w) => buildWorkoutSection(db, w)));

  const weightRows = [...bodyWeights]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((e) => `<tr><td>${e.date}</td><td>${e.weight} kg</td></tr>`)
    .join('');

  const measurementRows = [...bodyMeasurements]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(
      (e) =>
        `<tr><td>${e.date}</td><td>${e.waist ?? '–'}</td><td>${e.chest ?? '–'}</td><td>${e.arm ?? '–'}</td><td>${e.thigh ?? '–'}</td><td>${e.hip ?? '–'}</td></tr>`
    )
    .join('');

  const generatedAt = new Date().toLocaleString('es-ES');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, Roboto, Arial, sans-serif; color: #111; padding: 24px; }
  h1 { font-size: 22px; margin-bottom: 0; }
  h2 { font-size: 17px; margin-top: 28px; border-bottom: 2px solid #FF6A33; padding-bottom: 4px; }
  h3 { font-size: 14px; margin: 16px 0 6px; }
  .muted { color: #666; font-size: 12px; margin: 2px 0; }
  .subtitle { color: #666; font-size: 12px; margin-top: 2px; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
  th, td { text-align: left; padding: 4px 8px; font-size: 12px; border-bottom: 1px solid #eee; }
  th { background: #f5f5f5; }
  .status { float: right; font-size: 11px; color: #FF6A33; font-weight: bold; }
  .stats { display: flex; gap: 24px; margin: 8px 0; }
  .stat { font-size: 12px; }
  .stat b { display: block; font-size: 20px; }
  .workout { page-break-inside: avoid; margin-bottom: 8px; }
</style>
</head>
<body>
  <h1>Nemeus — Informe de datos</h1>
  <p class="subtitle">Generado el ${generatedAt}</p>

  <h2>Resumen</h2>
  <div class="stats">
    <div class="stat"><b>${streaks.current}</b>Racha actual</div>
    <div class="stat"><b>${streaks.best}</b>Mejor racha</div>
    <div class="stat"><b>${completedWorkouts.length}</b>Entrenamientos completados</div>
  </div>

  <h2>Peso corporal (${bodyWeights.length})</h2>
  ${weightRows ? `<table><thead><tr><th>Fecha</th><th>Peso</th></tr></thead><tbody>${weightRows}</tbody></table>` : '<p class="muted">Sin registros.</p>'}

  <h2>Medidas corporales (${bodyMeasurements.length})</h2>
  ${measurementRows ? `<table><thead><tr><th>Fecha</th><th>Cintura</th><th>Pecho</th><th>Brazo</th><th>Muslo</th><th>Cadera</th></tr></thead><tbody>${measurementRows}</tbody></table>` : '<p class="muted">Sin registros.</p>'}

  <h2>Historial de entrenamientos (${completedWorkouts.length})</h2>
  ${workoutSections.join('') || '<p class="muted">Sin entrenamientos completados todavía.</p>'}
</body>
</html>`;
}

export async function exportDataReport(db: SQLiteDatabase): Promise<void> {
  const html = await generateDataReportHtml(db);
  const { uri } = await Print.printToFileAsync({ html, base64: false });
  // expo-print names the file with a random id; share it with a readable name like the CSV/backup.
  let shareUri = uri;
  try {
    const named = new File(Paths.cache, `nemeus_informe_${todayISO()}.pdf`);
    if (named.exists) named.delete();
    await new File(uri).move(named);
    shareUri = named.uri;
  } catch (err) {
    console.warn('Could not rename the PDF, sharing it as is', err);
  }
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', dialogTitle: 'Exportar datos de Nemeus' });
  }
}
