import type { ImageSourcePropType } from 'react-native';

// Las fotos no van en el repositorio público (no son nuestras). Si falta una, metro.config.js la
// cambia por null (dev/fotosQueFaltan.js) y aquí se quita: la tarjeta enseña el icono de la pesa y las
// pantallas del ejercicio no ponen foto, como con los ejercicios propios.
const FOTOS: Record<string, ImageSourcePropType | null> = {
  press_pecho: require('../../assets/images/exercises/press_pecho.jpg'),
  press_inclinado: require('../../assets/images/exercises/press_inclinado.jpg'),
  pec_deck: require('../../assets/images/exercises/pec_deck.jpg'),
  press_pecho_maquina: require('../../assets/images/exercises/press_pecho_maquina.jpg'),
  press_hombro: require('../../assets/images/exercises/press_hombro.jpg'),
  elevaciones_laterales: require('../../assets/images/exercises/elevaciones_laterales.jpg'),
  pajaros_face_pull: require('../../assets/images/exercises/pajaros_face_pull.jpg'),
  triceps_polea: require('../../assets/images/exercises/triceps_polea.jpg'),
  extension_triceps: require('../../assets/images/exercises/extension_triceps.jpg'),
  jalon_pecho: require('../../assets/images/exercises/jalon_pecho.jpg'),
  remo: require('../../assets/images/exercises/remo.jpg'),
  remo_unilateral: require('../../assets/images/exercises/remo_unilateral.jpg'),
  pullover_polea: require('../../assets/images/exercises/pullover_polea.jpg'),
  curl_biceps: require('../../assets/images/exercises/curl_biceps.jpg'),
  curl_inclinado: require('../../assets/images/exercises/curl_inclinado.jpg'),
  curl_martillo: require('../../assets/images/exercises/curl_martillo.jpg'),
  farmers_walk: require('../../assets/images/exercises/farmers_walk.jpg'),
  hack_squat: require('../../assets/images/exercises/hack_squat.jpg'),
  prensa: require('../../assets/images/exercises/prensa.jpg'),
  peso_muerto_rumano: require('../../assets/images/exercises/peso_muerto_rumano.jpg'),
  curl_femoral: require('../../assets/images/exercises/curl_femoral.jpg'),
  hip_thrust: require('../../assets/images/exercises/hip_thrust.jpg'),
  gemelos: require('../../assets/images/exercises/gemelos.jpg'),
  crunch_polea: require('../../assets/images/exercises/crunch_polea.jpg'),
  elevaciones_piernas: require('../../assets/images/exercises/elevaciones_piernas.jpg'),
  trap_bar_deadlift: require('../../assets/images/exercises/trap_bar_deadlift.jpg'),
  sentadilla_bulgara: require('../../assets/images/exercises/sentadilla_bulgara.jpg'),
  extension_cuadriceps: require('../../assets/images/exercises/extension_cuadriceps.jpg'),
  // Sin foto propia en el banco de imágenes: reutilizan la de Farmer's Walk (mismo patrón de carga).
  farmers_walk_pesado: require('../../assets/images/exercises/farmers_walk.jpg'),
  suitcase_carry: require('../../assets/images/exercises/farmers_walk.jpg'),
  peso_muerto_rumano_mancuernas: require('../../assets/images/exercises/peso_muerto_rumano_mancuernas.jpg'),
};

/** Solo los ejercicios con foto de verdad en esta copia de la app. */
export const EXERCISE_IMAGES: Record<string, ImageSourcePropType> = Object.fromEntries(
  Object.entries(FOTOS).filter((entrada): entrada is [string, ImageSourcePropType] => entrada[1] != null)
);
