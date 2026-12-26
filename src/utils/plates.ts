/** Plates usually found in a gym, heaviest first (kg). */
export const PLATES = [25, 20, 15, 10, 5, 2.5, 1.25] as const;

/** Colours of competition plates, so the drawing matches what's on the rack. */
export const PLATE_COLOR: Record<number, string> = {
  25: '#D93636',
  20: '#2F6FDB',
  15: '#E2B414',
  10: '#2E9E55',
  5: '#E8E8E8',
  2.5: '#3A3A3A',
  1.25: '#B9BEC6',
};

export const BAR_OPTIONS = [20, 15, 10, 0] as const;

/**
 * Plates for ONE side of the bar to reach `total` kg (greedy, heaviest first). `leftover` is
 * what can't be made with these plates (e.g. 0,5 kg), so the screen can say so.
 */
export function platesPerSide(total: number, bar: number): { plates: number[]; leftover: number } {
  let perSide = Math.max(0, (total - bar) / 2);
  const plates: number[] = [];
  for (const p of PLATES) {
    while (perSide + 1e-9 >= p) {
      plates.push(p);
      perSide -= p;
    }
  }
  return { plates, leftover: Math.round(perSide * 2 * 100) / 100 };
}

/** Rounds to what the plates can actually make (2,5 kg steps with 1,25 kg plates). */
export function roundToLoadable(kg: number): number {
  return Math.round(kg / 2.5) * 2.5;
}

export interface WarmupStep {
  weight: number;
  reps: number;
  label: string;
}

/**
 * Ramp-up sets before the first working set of a heavy lift: the empty bar, then ~50 %, ~70 %
 * and ~85 % of the working weight with fewer reps each time. Steps that round to the same weight,
 * or to the working weight itself, are dropped. Nothing for light weights.
 */
export function warmupRamp(workWeight: number, bar: number): WarmupStep[] {
  if (!(workWeight > 0) || workWeight < bar + 15) return [];
  const steps: WarmupStep[] = [];
  if (bar > 0) steps.push({ weight: bar, reps: 10, label: 'Solo la barra' });
  for (const [pct, reps] of [
    [0.5, 8],
    [0.7, 5],
    [0.85, 3],
  ] as const) {
    const w = roundToLoadable(workWeight * pct);
    const prev = steps[steps.length - 1]?.weight ?? 0;
    if (w > prev && w < workWeight) steps.push({ weight: w, reps, label: `${Math.round(pct * 100)} %` });
  }
  return steps;
}

/** Exercises loaded on a barbell (or trap bar), where "which plates?" makes sense. */
const BARBELL_KEYS = new Set([
  'press_pecho',
  'press_banca_barra',
  'press_inclinado_barra',
  'press_cerrado',
  'press_militar',
  'remo_barra',
  'peso_muerto',
  'peso_muerto_rumano',
  'trap_bar_deadlift',
  'sentadilla_barra',
  'sentadilla_frontal',
  'hip_thrust',
  'curl_barra',
]);

export function usesBarbell(key: string, name: string): boolean {
  return BARBELL_KEYS.has(key) || /\bbarra\b|trap.?bar/i.test(name);
}
