// Ajustes guardados con nombres de antes del cambio de nombres (25/12/2026): Cristal pasó a llamarse
// Elysium. Se leen las claves viejas, se escriben las nuevas y se convierten una vez al abrir la base
// (src/utils/elysiumSync.ts › convertirClavesViejas). Pura: se prueba en scripts/test-puente.mjs.

export const CLAVES_RENOMBRADAS: readonly (readonly [viejo: string, nuevo: string])[] = [
  ['cristalEndpoint', 'elysiumEndpoint'],
  ['cristalKey', 'elysiumKey'],
  ['cristalPc', 'elysiumPc'],
  ['cristalLastSent', 'elysiumLastSent'],
  ['cristalLastError', 'elysiumLastError'],
];

/**
 * Qué hacer con los ajustes guardados: copiar cada clave vieja con valor a la nueva (si la nueva no
 * tiene ya uno; entonces manda la nueva) y borrar las viejas. Nada que hacer = listas vacías.
 */
export function planDeConversion(ajustes: Record<string, string | null | undefined>): { poner: [string, string][]; borrar: string[] } {
  const poner: [string, string][] = [];
  const borrar: string[] = [];
  for (const [viejo, nuevo] of CLAVES_RENOMBRADAS) {
    const valor = ajustes[viejo];
    if (valor === undefined || valor === null) continue;
    if (valor !== '' && !ajustes[nuevo]) poner.push([nuevo, valor]);
    borrar.push(viejo);
  }
  return { poner, borrar };
}
