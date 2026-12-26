import type { ExerciseGuide } from '@/constants/exerciseGuides';

/** "Cómo hacerlo" for the exercises added to the catalog in EXTRA_EXERCISES (db/seed.ts). */
export const EXTRA_EXERCISE_GUIDES: Record<string, ExerciseGuide> = {
  press_banca_barra: {
    description: 'Tumbado, con los pies firmes en el suelo, baja la barra hasta la parte media del pecho y empuja hasta extender.',
    tips: ['Omóplatos juntos y hacia abajo todo el rato', 'La barra baja en línea recta, sin rebotar', 'Muñecas rectas, encima de los codos'],
  },
  press_banca_mancuernas: {
    description: 'Como el press de banca pero con una mancuerna en cada mano: más recorrido y cada lado trabaja por su cuenta.',
    tips: ['Baja hasta notar estiramiento en el pecho', 'Junta las mancuernas arriba sin chocarlas', 'Codos a unos 45° del cuerpo'],
  },
  press_inclinado_barra: {
    description: 'Press con barra en banco inclinado (30–45°), llevando la barra a la parte alta del pecho.',
    tips: ['Inclinación moderada: más de 45° ya es hombro', 'Controla la bajada', 'Pies firmes y glúteo en el banco'],
  },
  aperturas_polea: {
    description: 'De pie entre dos poleas altas, junta las manos delante del pecho en arco, como si abrazaras un árbol.',
    tips: ['Codos ligeramente flexionados y fijos', 'Aprieta el pecho al juntar las manos', 'Vuelve despacio, notando el estiramiento'],
  },
  fondos_paralelas: {
    description: 'Colgado en las paralelas con los brazos estirados, baja flexionando los codos inclinando un poco el torso y sube.',
    tips: ['Baja hasta que el hombro quede a la altura del codo', 'Torso algo inclinado para trabajar más pecho', 'Si cuesta, usa la máquina asistida'],
  },
  flexiones: {
    description: 'Manos algo más abiertas que los hombros, cuerpo recto de la cabeza a los talones; baja el pecho al suelo y empuja.',
    tips: ['El cuerpo como una tabla: sin hundir la cadera', 'Codos a unos 45°, no abiertos en cruz', 'Si son pocas, empieza con las rodillas apoyadas'],
  },
  press_militar: {
    description: 'De pie, empuja la barra desde la clavícula hasta encima de la cabeza, metiendo la cabeza un poco al pasar.',
    tips: ['Glúteo y abdomen apretados para no arquear la espalda', 'La barra sube en línea recta', 'Arriba, brazos junto a las orejas'],
  },
  press_arnold: {
    description: 'Sentado, empieza con las mancuernas delante de la cara (palmas hacia ti) y gíralas mientras subes hasta tener las palmas hacia delante.',
    tips: ['Giro fluido, sin prisa', 'No bloquees los codos arriba', 'Espalda apoyada en el respaldo'],
  },
  elevaciones_frontales: {
    description: 'De pie, sube las mancuernas (o un disco) por delante hasta la altura de los ojos y baja controlado.',
    tips: ['Sin balancear el cuerpo', 'Brazos casi rectos', 'Peso ligero: es un ejercicio pequeño'],
  },
  elevaciones_laterales_polea: {
    description: 'De lado a una polea baja, sube el brazo hacia fuera hasta la altura del hombro, cruzando el cable por delante.',
    tips: ['Tensión constante durante todo el recorrido', 'Lidera el movimiento con el codo', 'Sin encoger el trapecio'],
  },
  face_pull: {
    description: 'Con la cuerda en una polea a la altura de la cara, tira hacia la frente separando las manos al final.',
    tips: ['Codos altos, a la altura de los hombros', 'Aprieta los omóplatos al final', 'Peso moderado, movimiento controlado'],
  },
  remo_menton: {
    description: 'De pie, sube la barra o las mancuernas pegadas al cuerpo hasta la altura del pecho, abriendo los codos.',
    tips: ['No subas más allá del pecho si molesta el hombro', 'Agarre más abierto que los hombros', 'Los codos siempre por encima de las manos'],
  },
  press_frances: {
    description: 'Tumbado, con la barra Z sobre la cara, flexiona solo los codos bajándola hacia la frente y extiende.',
    tips: ['Codos fijos apuntando al techo', 'Baja despacio', 'Que no se abran los codos hacia fuera'],
  },
  press_cerrado: {
    description: 'Press de banca con las manos a la anchura de los hombros, codos pegados al cuerpo, para cargar el tríceps.',
    tips: ['No juntes demasiado las manos: cuida las muñecas', 'Codos rozando el torso al bajar', 'Bloquea arriba apretando el tríceps'],
  },
  fondos_banco: {
    description: 'Manos en el borde de un banco detrás de ti, baja flexionando los codos y empuja hasta estirar.',
    tips: ['Espalda pegada al banco', 'Baja hasta unos 90° de codo', 'Pies más lejos = más difícil'],
  },
  patada_triceps: {
    description: 'Inclinado con el brazo pegado al cuerpo, extiende el codo hacia atrás hasta tener el brazo recto.',
    tips: ['El brazo no se mueve, solo el antebrazo', 'Aprieta un segundo arriba', 'Peso ligero y controlado'],
  },
  dominadas: {
    description: 'Colgado de la barra, sube hasta que la barbilla pase la barra y baja hasta estirar los brazos.',
    tips: ['Empieza el movimiento bajando los omóplatos', 'Sin balanceo', 'Si no salen, usa banda o máquina asistida'],
  },
  remo_barra: {
    description: 'Inclinado unos 45° con la espalda recta, tira de la barra hacia el ombligo y baja controlado.',
    tips: ['Espalda neutra, nada de redondearla', 'Codos pegados al cuerpo', 'Aprieta la espalda arriba un segundo'],
  },
  remo_polea_baja: {
    description: 'Sentado frente a la polea, tira del agarre hacia el abdomen manteniendo el torso quieto.',
    tips: ['Pecho fuera y hombros atrás al final', 'No te balancees hacia atrás', 'Estira los brazos del todo al volver'],
  },
  jalon_estrecho: {
    description: 'Jalón con agarre estrecho (triángulo), tirando hacia la parte alta del pecho.',
    tips: ['Inclínate un poco hacia atrás', 'Codos hacia abajo y atrás', 'Controla la subida'],
  },
  peso_muerto: {
    description: 'Con la barra pegada a las espinillas, levántala estirando cadera y rodillas a la vez, con la espalda recta.',
    tips: ['La barra sube rozando las piernas', 'Espalda neutra de principio a fin', 'Empuja el suelo con los pies, no tires con los brazos'],
  },
  hiperextensiones: {
    description: 'En el banco de hiperextensiones, baja el torso doblando la cadera y sube hasta quedar en línea con las piernas.',
    tips: ['No subas más allá de la línea recta', 'Movimiento lento', 'Aprieta el glúteo arriba'],
  },
  encogimientos: {
    description: 'De pie con peso en las manos, sube los hombros hacia las orejas y bájalos despacio.',
    tips: ['Solo hombros: brazos estirados', 'Sin girar los hombros en círculo', 'Mantén arriba un segundo'],
  },
  curl_barra: {
    description: 'De pie con la barra, flexiona los codos subiéndola hasta los hombros y baja controlado.',
    tips: ['Codos pegados al cuerpo', 'Sin balancear la espalda', 'Baja del todo para usar todo el recorrido'],
  },
  curl_scott: {
    description: 'Con los brazos apoyados en el banco Scott, flexiona los codos y baja casi hasta estirarlos.',
    tips: ['No estires del todo de golpe abajo', 'Sube sin despegar los brazos del banco', 'Peso algo menor que en el curl normal'],
  },
  curl_polea: {
    description: 'Frente a una polea baja, flexiona los codos llevando la barra hacia los hombros.',
    tips: ['Tensión constante gracias al cable', 'Codos quietos', 'Aprieta el bíceps arriba'],
  },
  curl_concentrado: {
    description: 'Sentado, con el codo apoyado en el interior del muslo, sube la mancuerna hacia el hombro.',
    tips: ['El brazo no se mueve del muslo', 'Gira un poco la muñeca hacia fuera arriba', 'Baja muy despacio'],
  },
  curl_muneca: {
    description: 'Con los antebrazos apoyados en un banco, flexiona solo las muñecas subiendo la barra o mancuerna.',
    tips: ['Recorrido completo', 'Peso ligero, muchas repeticiones', 'Que solo se muevan las muñecas'],
  },
  sentadilla_barra: {
    description: 'Con la barra en la espalda alta, baja como si te sentaras hasta al menos la paralela y sube empujando el suelo.',
    tips: ['Rodillas en la dirección de los pies', 'Pecho arriba y espalda neutra', 'Talones siempre apoyados'],
  },
  sentadilla_frontal: {
    description: 'Sentadilla con la barra apoyada delante, sobre los hombros, manteniendo el torso muy recto.',
    tips: ['Codos altos para que no se caiga la barra', 'Torso vertical', 'Baja controlado'],
  },
  sentadilla_goblet: {
    description: 'Sentadilla sujetando una mancuerna o kettlebell pegada al pecho.',
    tips: ['Codos entre las rodillas abajo', 'Pecho arriba', 'Ideal para aprender la técnica'],
  },
  zancadas: {
    description: 'Da un paso largo y baja hasta que la rodilla de atrás casi toque el suelo; vuelve y cambia de pierna.',
    tips: ['La rodilla delantera no se va hacia dentro', 'Torso recto', 'Empuja con el talón de delante'],
  },
  subidas_cajon: {
    description: 'Sube a un cajón o banco con una pierna, empujando con ella hasta quedar de pie arriba, y baja controlado.',
    tips: ['Todo el pie encima del cajón', 'No te impulses con la pierna de abajo', 'Altura que deje la rodilla a unos 90°'],
  },
  aductores: {
    description: 'En la máquina de aductores, junta las piernas contra los rodillos y vuelve despacio.',
    tips: ['Espalda apoyada', 'Sin impulso', 'Aprieta un segundo al cerrar'],
  },
  curl_femoral_sentado: {
    description: 'Sentado en la máquina, flexiona las rodillas llevando el rodillo hacia abajo y atrás.',
    tips: ['Ajusta la máquina a tus rodillas', 'Aprieta al final', 'Vuelve despacio'],
  },
  buenos_dias: {
    description: 'Con la barra en la espalda y rodillas algo flexionadas, inclina el torso hacia delante doblando la cadera y vuelve.',
    tips: ['Espalda recta siempre', 'Lleva la cadera hacia atrás', 'Peso ligero: es un ejercicio de técnica'],
  },
  abductores: {
    description: 'En la máquina de abductores, abre las piernas contra los rodillos y vuelve controlado.',
    tips: ['Inclinarte un poco hacia delante carga más el glúteo', 'Sin impulso', 'Aguanta un segundo abierto'],
  },
  patada_gluteo: {
    description: 'Con el tobillo enganchado a una polea baja, lleva la pierna hacia atrás estirando la cadera.',
    tips: ['No arquees la zona lumbar', 'Aprieta el glúteo al final', 'Movimiento corto y controlado'],
  },
  puente_gluteo: {
    description: 'Tumbado boca arriba con las rodillas flexionadas, sube la cadera hasta alinear rodillas, cadera y hombros.',
    tips: ['Empuja con los talones', 'Aprieta el glúteo arriba 1–2 segundos', 'Añade peso sobre la cadera cuando sea fácil'],
  },
  gemelos_sentado: {
    description: 'Sentado en la máquina, sube los talones todo lo posible y bájalos hasta notar estiramiento.',
    tips: ['Recorrido completo', 'Pausa arriba', 'Sin rebotar abajo'],
  },
  plancha: {
    description: 'Apoyado en antebrazos y puntas de los pies, mantén el cuerpo recto como una tabla el tiempo marcado.',
    tips: ['Ni cadera hundida ni culo en pompa', 'Abdomen y glúteo apretados', 'Respira normal'],
  },
  plancha_lateral: {
    description: 'De lado, apoyado en un antebrazo y el borde del pie, mantén el cuerpo en línea recta.',
    tips: ['La cadera no cae', 'Codo debajo del hombro', 'Haz los dos lados'],
  },
  rueda_abdominal: {
    description: 'De rodillas, rueda hacia delante estirando el cuerpo todo lo que puedas sin arquear la espalda y vuelve.',
    tips: ['Abdomen apretado todo el rato', 'Empieza con poco recorrido', 'Vuelve tirando con el abdomen, no con los brazos'],
  },
  crunch: {
    description: 'Tumbado con las rodillas flexionadas, despega los hombros del suelo encogiendo el abdomen.',
    tips: ['No tires del cuello con las manos', 'Recorrido corto, contracción fuerte', 'Exhala al subir'],
  },
  rodillas_colgado: {
    description: 'Colgado de una barra, sube las rodillas hacia el pecho y bájalas sin balancearte.',
    tips: ['Enrolla la pelvis al subir', 'Sin balanceo', 'Baja despacio'],
  },
  press_pallof: {
    description: 'De lado a una polea a la altura del pecho, empuja el agarre al frente y aguanta sin dejar que el cable te gire.',
    tips: ['Cadera y hombros mirando al frente', 'Brazos estirados 2 segundos', 'Haz los dos lados'],
  },
  kettlebell_swing: {
    description: 'Con la kettlebell entre las piernas, impúlsala hasta la altura del pecho con un golpe de cadera.',
    tips: ['La fuerza sale de la cadera, no de los brazos', 'Espalda recta', 'Aprieta el glúteo arriba'],
  },
  empuje_trineo: {
    description: 'Empuja el trineo con los brazos estirados y el cuerpo inclinado, dando pasos cortos y potentes.',
    tips: ['Cuerpo inclinado unos 45°', 'Pasos rápidos y cortos', 'Mira al suelo unos metros por delante'],
  },
  burpees: {
    description: 'Desde de pie, baja a plancha, haz una flexión (opcional), recoge los pies y salta arriba.',
    tips: ['Ritmo constante mejor que rápido y roto', 'Aterriza suave', 'Cuerpo recto en la plancha'],
  },
  cuerdas_batida: {
    description: 'Con una cuerda en cada mano, haz ondas alternando los brazos el tiempo marcado.',
    tips: ['Rodillas flexionadas y core firme', 'Ondas largas, hasta el anclaje', 'Mantén el ritmo'],
  },
  remo_ergometro: {
    description: 'En la máquina de remo: empuja con las piernas, luego inclina el torso y tira del agarre al abdomen.',
    tips: ['Orden: piernas, torso, brazos', 'Al volver, al revés', 'Espalda recta'],
  },
  peso_muerto_rumano_mancuernas: {
    description:
      'De pie con una mancuerna en cada mano y las rodillas un poco flexionadas: lleva la cadera hacia atrás bajando las mancuernas pegadas a las piernas hasta notar el femoral, y sube apretando el glúteo.',
    tips: [
      'Espalda recta todo el rato: baja solo hasta donde la mantienes así',
      'Las mancuernas rozan las piernas, no se alejan',
      'Si se te resbalan, usa correas o magnesio antes que soltar la técnica',
    ],
  },
};
