/**
 * Short label for a muscle group, for narrow places (volume bars, chips): "Piernas (femoral)" →
 * "Femoral", "Fuerza funcional" → "Funcional"… Unknown or custom groups are returned as typed.
 */
const SHORT: Record<string, string> = {
  'piernas (femoral)': 'Femoral',
  'piernas (gemelos)': 'Gemelos',
  'piernas / espalda': 'Pierna/esp.',
  'fuerza funcional': 'Funcional',
  'antebrazo / agarre': 'Antebrazo',
  'bíceps / antebrazo': 'Bíceps',
};

export function shortMuscleGroup(group: string): string {
  return SHORT[group.trim().toLowerCase()] ?? group;
}

/**
 * Adds up groups that end up with the same short label ("Bíceps" and "Bíceps / antebrazo"), so a
 * list never shows the same muscle twice. Keeps the biggest first.
 */
export function mergeByShortGroup<T extends { muscleGroup: string; completedSets: number }>(rows: T[]): T[] {
  const byLabel = new Map<string, T>();
  for (const row of rows) {
    const label = shortMuscleGroup(row.muscleGroup);
    const prev = byLabel.get(label);
    byLabel.set(label, prev ? { ...prev, completedSets: prev.completedSets + row.completedSets } : { ...row, muscleGroup: label });
  }
  return [...byLabel.values()].sort((a, b) => b.completedSets - a.completedSets);
}
