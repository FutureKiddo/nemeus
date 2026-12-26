import { EXTRA_EXERCISE_GUIDES } from '@/constants/exerciseGuidesExtra';

export interface ExerciseGuide {
  description: string;
  tips: string[];
}

const BASE_GUIDES: Record<string, ExerciseGuide> = {
  press_pecho: {
    description:
      'Tumbado en el banco, baja la barra controlada hasta tocar el pecho y empuja hacia arriba extendiendo los brazos.',
    tips: [
      'Agarre a la anchura donde el antebrazo queda vertical en el punto medio',
      'Baja el doble de lento de lo que subes',
      'Aprieta el pecho arriba sin bloquear los codos de golpe',
    ],
  },
  press_inclinado: {
    description:
      'Igual que el press de pecho pero en banco inclinado, apuntando la barra hacia la parte alta del pecho.',
    tips: [
      'La barra toca la parte alta del pecho, no el cuello',
      'Controla la bajada',
      'Mantén los omóplatos apretados contra el banco',
    ],
  },
  pec_deck: {
    description: 'Sentado, junta las manijas delante del pecho apretando el pectoral, y vuelve controlado.',
    tips: [
      'Brazos paralelos al suelo al empezar',
      'No uses impulso, controla todo el recorrido',
      'Aprieta 1 segundo en el punto de contracción',
    ],
  },
  press_pecho_maquina: {
    description: 'Sentado en la máquina, empuja las manijas hacia delante extendiendo los codos.',
    tips: [
      'Pecho arriba y omóplatos hacia atrás desde el inicio',
      'No sueltes el peso del todo entre repeticiones',
      'Empuja con el pecho, no solo con los brazos',
    ],
  },
  press_hombro: {
    description:
      'Sentado con las mancuernas a la altura de los hombros, empuja hacia arriba hasta casi juntarlas arriba.',
    tips: [
      'Palmas mirando hacia delante',
      'No bloquees los codos de golpe arriba',
      'Baja controlado hasta la altura del hombro',
    ],
  },
  elevaciones_laterales: {
    description:
      'De pie, eleva las mancuernas hacia los lados hasta la altura del hombro, como si vertieras agua de una jarra.',
    tips: [
      'No balancees el torso, el movimiento es solo del brazo',
      'Codo ligeramente flexionado todo el recorrido',
      'No hace falta subir más arriba del hombro',
    ],
  },
  pajaros_face_pull: {
    description: 'En la polea alta con cuerda, tira hacia tu cara separando las manos a la vez.',
    tips: [
      'Brazos altos, paralelos al suelo',
      'Aprieta los omóplatos al final del recorrido',
      'Peso ligero-medio: es para salud de hombro, no para cargar mucho',
    ],
  },
  triceps_polea: {
    description: 'De pie en la polea alta, empuja la barra hacia abajo hasta extender los codos del todo.',
    tips: ['Codos pegados al cuerpo, no se mueven', 'Solo el antebrazo se desplaza', 'Aprieta el tríceps abajo 1 segundo'],
  },
  extension_triceps: {
    description: 'Con la cuerda detrás de la cabeza, extiende los codos hacia arriba estirando el tríceps.',
    tips: ['Codos apuntando al techo, no se abren', 'Sube solo desde el codo', 'Controla la bajada para sentir el estiramiento'],
  },
  jalon_pecho: {
    description: 'Sentado en la polea alta, tira de la barra hacia la parte alta del pecho llevando los codos abajo y atrás.',
    tips: ['Pecho fuera, espalda ligeramente arqueada', 'Tira con la espalda, no con los brazos', 'Sube controlado hasta estirar del todo'],
  },
  remo: {
    description: 'Tira de las manijas hacia el abdomen manteniendo el torso fijo, apretando la espalda al final.',
    tips: ['No balancees el torso hacia atrás', 'Codos cerca del cuerpo', 'Aprieta los omóplatos 1 segundo al final'],
  },
  remo_unilateral: {
    description: 'Apoyado en el banco con una rodilla y una mano, tira de la mancuerna hacia el costado del pecho.',
    tips: ['Espalda recta, no rotes el torso', 'Tira con la espalda, no con el brazo', 'Codo cerca del cuerpo todo el recorrido'],
  },
  pullover_polea: {
    description:
      'Tumbado perpendicular al banco, baja la mancuerna en arco por detrás de la cabeza manteniendo los brazos casi rectos.',
    tips: [
      'Brazos casi rectos todo el recorrido',
      'Baja hasta sentir estiramiento en el pecho, sin forzar el hombro',
      'Asegúrate de que los discos de la mancuerna estén bien apretados',
    ],
  },
  curl_biceps: {
    description: 'De pie con la barra, flexiona los codos llevando la barra hacia los hombros.',
    tips: ['Codos pegados al torso, no se adelantan', 'Solo el antebrazo se mueve', 'Aprieta arriba y baja controlado'],
  },
  curl_inclinado: {
    description: 'Sentado en banco inclinado con las mancuernas colgando, flexiona los codos hacia los hombros.',
    tips: ['El banco inclinado estira más el bíceps abajo', 'Codos fijos, no los adelantes', 'Controla sobre todo la bajada'],
  },
  curl_martillo: {
    description: 'Igual que el curl normal pero con las palmas mirándose entre sí (agarre neutro) todo el recorrido.',
    tips: ['Palmas siempre encaradas, no gires la muñeca', 'Codos pegados al cuerpo', 'Trabaja también antebrazo y agarre'],
  },
  farmers_walk: {
    description: 'Con un peso en cada mano, camina con pasos cortos y rápidos manteniendo la espalda recta.',
    tips: ['Pecho arriba, hombros atrás, no te encorves', 'Pasos cortos y controlados, no zancadas', 'Aprieta el agarre fuerte todo el recorrido'],
  },
  hack_squat: {
    description:
      'En la máquina, baja flexionando las rodillas hasta que el muslo quede algo por debajo de paralelo, y empuja con el talón para subir.',
    tips: ['Espalda siempre pegada al respaldo', 'Las rodillas no deben sobrepasar mucho la punta del pie', 'Empuja con el talón, no con la punta'],
  },
  prensa: {
    description: 'Sentado en la máquina, baja la plataforma hasta que las piernas formen 90° y empuja de vuelta.',
    tips: ['No bloquees las rodillas arriba', 'Pies a la anchura de los hombros', 'Empuja principalmente con el talón'],
  },
  peso_muerto_rumano: {
    description:
      'Con la barra al frente, empuja la cadera hacia atrás bajando la barra pegada a las piernas, con las rodillas casi rectas.',
    tips: ['Espalda recta todo el rato, no redondees', 'Rodillas casi rectas, apenas flexionadas', 'La barra roza las piernas al bajar y subir'],
  },
  curl_femoral: {
    description: 'Tumbado boca abajo en la máquina, flexiona las rodillas llevando el rodillo hacia los glúteos.',
    tips: ['Cadera pegada al banco todo el rato', 'Aprieta 1 segundo arriba', 'Baja controlado, no dejes caer el peso'],
  },
  hip_thrust: {
    description: 'Con la espalda apoyada en el banco y la barra sobre la cadera, empuja la cadera hacia arriba hasta extender del todo.',
    tips: ['Barbilla metida, no mires al techo', 'Empuja con los talones', 'Aprieta el glúteo fuerte arriba'],
  },
  gemelos: {
    description: 'Sube los talones lo máximo posible extendiendo el tobillo, y baja controlado hasta estirar la pantorrilla.',
    tips: ['Rodillas con ligera flexión, nunca bloqueadas', 'Recorrido completo: arriba y abajo del todo', 'Aprieta 1 segundo arriba'],
  },
  crunch_polea: {
    description: 'De rodillas bajo la polea con la cuerda junto a la cara, flexiona la cintura llevando los codos hacia los muslos.',
    tips: ['El movimiento es de cintura, no de cadera', 'No uses tanto peso que trabaje la lumbar', 'Aprieta el abdomen 1 segundo abajo'],
  },
  elevaciones_piernas: {
    description:
      'En la silla romana: espalda pegada al respaldo y antebrazos en los apoyos. Sube las piernas hasta que formen 90° con el torso y bájalas despacio.',
    tips: [
      'Sin balanceo: que suba el abdomen, no el impulso',
      'Arriba, lleva un poco la pelvis hacia delante para que trabaje el abdomen y no solo la cadera',
      'Para hacerlo más difícil: piernas rectas, 1–2 s de pausa arriba o una mancuerna entre los pies',
    ],
  },
  trap_bar_deadlift: {
    description:
      'De pie dentro de la barra hexagonal, baja la cadera y empuja a través de los talones extendiendo cadera y rodillas a la vez.',
    tips: ['Espalda recta todo el rato, pecho arriba', 'La barra sube pegada al cuerpo', 'Baja el peso controlado, no lo sueltes de golpe'],
  },
  sentadilla_bulgara: {
    description:
      'Con el pie trasero elevado y mancuernas en las manos, baja flexionando la pierna delantera hasta casi tocar la rodilla trasera al suelo.',
    tips: ['La rodilla delantera no se va hacia dentro', 'Empuja con el talón delantero para subir', 'Empieza sin peso hasta dominar el equilibrio'],
  },
  extension_cuadriceps: {
    description: 'Sentado en la máquina, extiende las rodillas levantando el peso hasta casi estirar la pierna del todo.',
    tips: ['No pases de 90° al bajar si te molesta la rodilla', 'Aprieta el cuádriceps arriba 1 segundo', 'Baja controlado'],
  },
  farmers_walk_pesado: {
    description:
      'Igual que el Farmer\'s Walk normal pero con más peso — prioriza mantener la técnica antes que la velocidad.',
    tips: ['Pecho arriba, hombros atrás, no te encorves', 'Pasos cortos y controlados', 'Suelta el peso con cuidado si pierdes la forma'],
  },
  suitcase_carry: {
    description:
      'Como el Farmer\'s Walk pero con peso en una sola mano — camina manteniendo el torso recto sin inclinarte hacia el lado cargado.',
    tips: ['No te inclines hacia el lado del peso', 'Core apretado para no torcer la cintura', 'Cambia de mano entre series'],
  },
};

export const EXERCISE_GUIDES: Record<string, ExerciseGuide> = { ...BASE_GUIDES, ...EXTRA_EXERCISE_GUIDES };
