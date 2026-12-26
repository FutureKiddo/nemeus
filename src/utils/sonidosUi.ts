/**
 * Los sonidos de la interfaz de Nemeus («hierro y brasa», hechos con scripts/sonidos_nemeus.py).
 *
 * Solo suenan en los momentos que importan (serie hecha, empezar, terminar, récord, error): en el
 * gimnasio suena tu música y cada sonido la baja un instante (expo-audio pide el foco «con
 * agachado» y lo suelta al acabar), así que los toques normales vibran en vez de sonar.
 * Se apagan en Ajustes › Sonidos.
 */
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';

export type SonidoUi =
  | 'toque'
  | 'abrir'
  | 'cerrar'
  | 'serie'
  | 'desmarcar'
  | 'empezar'
  | 'descanso'
  | 'terminar'
  | 'record'
  | 'deslizar'
  | 'error';

const FUENTES: Record<SonidoUi, number> = {
  toque: require('../../assets/sounds/n_toque.wav'),
  abrir: require('../../assets/sounds/n_abrir.wav'),
  cerrar: require('../../assets/sounds/n_cerrar.wav'),
  serie: require('../../assets/sounds/n_serie.wav'),
  desmarcar: require('../../assets/sounds/n_desmarcar.wav'),
  empezar: require('../../assets/sounds/n_empezar.wav'),
  descanso: require('../../assets/sounds/n_descanso.wav'),
  terminar: require('../../assets/sounds/n_terminar.wav'),
  record: require('../../assets/sounds/n_record.wav'),
  deslizar: require('../../assets/sounds/n_deslizar.wav'),
  error: require('../../assets/sounds/n_error.wav'),
};

let activos = true;
const reproductores = new Map<SonidoUi, AudioPlayer>();

/** Lo último que ha sonado (o habría sonado con los sonidos apagados): para las pruebas. */
export const registroSonidos: SonidoUi[] = [];

export function activarSonidos(on: boolean) {
  activos = on;
}

export function sonar(s: SonidoUi) {
  registroSonidos.push(s);
  if (registroSonidos.length > 40) registroSonidos.shift();
  if (!activos) return;
  try {
    let p = reproductores.get(s);
    if (!p) {
      p = createAudioPlayer(FUENTES[s]);
      reproductores.set(s, p);
    }
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // Sin audio (p. ej. el navegador aún no deja sonar nada): no pasa nada.
  }
}
