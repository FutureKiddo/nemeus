import Constants from 'expo-constants';

import { infoNativa } from '../../modules/gym-widget/puente';
import { BASE_NUEVA, BASE_VIEJA } from '@/utils/puenteCore';

// Qué app es esta. El mismo código da la Nemeus nueva (com.nocheconfy.nemeus) y el puente del
// paquete viejo (PAQUETE_VIEJO, 1.7.2): ver android/app/build.gradle.
// Se lee una vez al cargar: no cambia mientras la app está abierta.

const info = infoNativa();

/** Esta app es el puente viejo (sigue usando su base gymtracker.db). */
export const ES_PUENTE = info?.esPuente ?? false;

/** El archivo de la base de esta app. */
export const NOMBRE_BASE = ES_PUENTE ? BASE_VIEJA : BASE_NUEVA;

/** La versión instalada de verdad (la del APK; app.json solo vale para la vista previa web). */
export function versionApp(): string {
  return info?.version || Constants.expoConfig?.version || '';
}
