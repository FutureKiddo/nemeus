/**
 * Los diseños de la app (se eligen en Ajustes › Diseño). Cada uno tiene su paleta (clara y
 * oscura), sus letras, la forma de sus tarjetas y su botón principal:
 *
 * - Nemeus (el de por defecto): negro de Elysium, paneles sin bordes y el acento brasa; títulos en
 *   Inter Tight 800 en mayúsculas, texto en Inter. La identidad de la app dentro de la familia Dylancius.
 * - Suizo: blanco, negro y rojo, filetes, esquinas rectas, Inter muy grande.
 * - Expresivo: tonos lila suaves, formas muy redondeadas y asimétricas, letra Outfit.
 * - Neón: negro con un acento lima eléctrico, titulares en Anton, letra Space Grotesk.
 * - Bento: baldosas de colores sobre negro, letra Space Grotesk.
 * - Revista deportiva: papel, negro y naranja, titulares en Bebas Neue, filetes y esquinas rectas.
 *
 * Los degradados son estilos de React Native (`experimental_backgroundImage`, nueva arquitectura)
 * y en la vista previa web, `backgroundImage` de CSS: sin librerías nativas nuevas.
 */
import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export type DisenoId = 'nemeus' | 'suizo' | 'expresivo' | 'neon' | 'bento' | 'revista';
export type Modo = 'light' | 'dark';

/** Los colores de siempre (las pantallas los usan por nombre), sin el acento. */
export interface Paleta {
  text: string;
  background: string;
  backgroundElement: string;
  backgroundSelected: string;
  textSecondary: string;
  success: string;
  successSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  border: string;
}

/** Una familia por peso (las letras propias no hacen negritas en Android: un archivo por peso). */
export interface Fuentes {
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  /** La de los títulos (type="title" y "subtitle"). */
  titulo: string;
}

export interface Diseno {
  id: DisenoId;
  nombre: string;
  descripcion: string;
  /** El modo con el que se pensó (el de «Del diseño» en Ajustes). */
  modoNatural: Modo;
  /** El color de acento de este diseño (se pone al elegirlo; luego se puede cambiar). */
  acento: string;
  /** Acentos que combinan con este diseño, para el selector de color. */
  acentos: readonly { name: string; value: string }[];
  paletas: Record<Modo, Paleta>;
  fuentes: Fuentes;
  /** Títulos: en mayúsculas (Revista, Neón), su escala respecto al tamaño normal y el espaciado. */
  titulo: { mayusculas: boolean; escala: number; espaciado: number };
  /** Colores de apoyo (baldosas de Bento y Expresivo, muestras del selector). */
  extras: readonly string[];
}

/** Un degradado CSS como fondo (en el móvil y en la vista previa web). */
export function degradado(css: string): ViewStyle {
  return (Platform.OS === 'web' ? { backgroundImage: css } : { experimental_backgroundImage: css }) as ViewStyle;
}

// ── Colores ──────────────────────────────────────────────────────────────────────────────────

function rgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

/** Mezcla dos colores: t = 0 es el primero, t = 1 el segundo. */
export function mezclar(a: string, b: string, t: number): string {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const c = (x: number, y: number) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${c(r1, r2)}${c(g1, g2)}${c(b1, b2)}`.toUpperCase();
}

function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** El color del texto que va encima de un fondo de este color (negro casi puro o blanco). */
export function sobre(fondo: string): string {
  return contraste('#FFFFFF', fondo) >= contraste('#0A0A0A', fondo) ? '#FFFFFF' : '#0A0A0A';
}

/**
 * El acento como color de texto sobre el fondo: si apenas se lee (el lima de Neón en modo claro,
 * un negro en modo oscuro…), se oscurece o se aclara hasta que se lea bien. Los rellenos grandes
 * (el botón principal) siguen usando el acento tal cual.
 */
export function acentoLegible(acento: string, fondo: string, modo: Modo): string {
  if (contraste(acento, fondo) >= 3.5) return acento;
  const hacia = modo === 'light' ? '#000000' : '#FFFFFF';
  for (let t = 0.1; t < 1; t += 0.1) {
    const c = mezclar(acento, hacia, t);
    if (contraste(c, fondo) >= 4.5) return c;
  }
  return hacia;
}

// ── Letras ───────────────────────────────────────────────────────────────────────────────────

const INTER: Omit<Fuentes, 'titulo'> = {
  400: 'Inter_400Regular',
  500: 'Inter_500Medium',
  600: 'Inter_600SemiBold',
  700: 'Inter_700Bold',
  800: 'Inter_800ExtraBold',
};

const SPACE_GROTESK: Omit<Fuentes, 'titulo'> = {
  400: 'SpaceGrotesk_400Regular',
  500: 'SpaceGrotesk_500Medium',
  600: 'SpaceGrotesk_600SemiBold',
  700: 'SpaceGrotesk_700Bold',
  800: 'SpaceGrotesk_700Bold',
};

// ── Los diseños ──────────────────────────────────────────────────────────────────────────────

export const DISENOS: Record<DisenoId, Diseno> = {
  nemeus: {
    id: 'nemeus',
    nombre: 'Nemeus',
    descripcion: 'Negro, paneles lisos y el naranja brasa',
    modoNatural: 'dark',
    acento: '#FF7A45',
    acentos: [
      { name: 'Brasa', value: '#FF7A45' },
      { name: 'Ámbar', value: '#FFB547' },
      { name: 'Rubí', value: '#FF4D5E' },
      { name: 'Hielo', value: '#8FD3FF' },
    ],
    paletas: {
      dark: {
        text: '#F5F5F7',
        background: '#000000',
        backgroundElement: '#141416',
        backgroundSelected: '#1C1C1F',
        textSecondary: '#9A9AA0',
        success: '#5FD38A',
        successSoft: '#10291A',
        danger: '#FF5A5F',
        dangerSoft: '#3A1416',
        warning: '#FFB547',
        warningSoft: '#3A2A10',
        border: '#26262A',
      },
      light: {
        text: '#0B0B0C',
        background: '#F5F5F7',
        backgroundElement: '#FFFFFF',
        backgroundSelected: '#E9E9EC',
        textSecondary: '#5E5E66',
        success: '#14834A',
        successSoft: '#DCF2E4',
        danger: '#C8283A',
        dangerSoft: '#FADDE1',
        warning: '#A85F00',
        warningSoft: '#F8E7CC',
        border: '#DEDEE3',
      },
    },
    fuentes: {
      400: 'Inter_400Regular',
      500: 'Inter_500Medium',
      600: 'Inter_600SemiBold',
      700: 'Inter_700Bold',
      800: 'InterTight_800ExtraBold',
      titulo: 'InterTight_800ExtraBold',
    },
    titulo: { mayusculas: true, escala: 1.04, espaciado: -0.6 },
    extras: ['#FFB547', '#26262A'],
  },
  suizo: {
    id: 'suizo',
    nombre: 'Suizo',
    descripcion: 'Blanco, negro y rojo; filetes y cifras enormes',
    modoNatural: 'light',
    acento: '#E30613',
    acentos: [
      { name: 'Rojo', value: '#E30613' },
      { name: 'Azul', value: '#0047FF' },
      { name: 'Negro', value: '#111111' },
      { name: 'Naranja', value: '#FF5F00' },
    ],
    paletas: {
      light: {
        text: '#111111',
        background: '#FFFFFF',
        backgroundElement: '#F3F3F3',
        backgroundSelected: '#E4E4E4',
        textSecondary: '#555555',
        success: '#00875A',
        successSoft: '#DDF3EA',
        danger: '#B00020',
        dangerSoft: '#FBE3E6',
        warning: '#B25E00',
        warningSoft: '#FBE9D3',
        border: '#DDDDDD',
      },
      dark: {
        text: '#F5F5F5',
        background: '#0B0B0B',
        backgroundElement: '#171717',
        backgroundSelected: '#262626',
        textSecondary: '#A8A8A8',
        success: '#3DD17A',
        successSoft: '#12301F',
        danger: '#FF5A5F',
        dangerSoft: '#3A1416',
        warning: '#FFB04D',
        warningSoft: '#3A2810',
        border: '#333333',
      },
    },
    fuentes: { ...INTER, titulo: 'Inter_800ExtraBold' },
    titulo: { mayusculas: false, escala: 1, espaciado: -1.2 },
    extras: ['#111111', '#DDDDDD'],
  },
  expresivo: {
    id: 'expresivo',
    nombre: 'Expresivo',
    descripcion: 'Tonos suaves y formas muy redondeadas',
    modoNatural: 'light',
    acento: '#6750A4',
    acentos: [
      { name: 'Lila', value: '#6750A4' },
      { name: 'Turquesa', value: '#006A6A' },
      { name: 'Frambuesa', value: '#984061' },
      { name: 'Azul', value: '#0061A4' },
    ],
    paletas: {
      light: {
        text: '#1D1B20',
        background: '#FEF7FF',
        backgroundElement: '#F3EDF7',
        backgroundSelected: '#E8DEF8',
        textSecondary: '#49454F',
        success: '#146C2E',
        successSoft: '#C4EED0',
        danger: '#B3261E',
        dangerSoft: '#F9DEDC',
        warning: '#7D5700',
        warningSoft: '#FFDDB3',
        border: '#CAC4D0',
      },
      dark: {
        text: '#E6E0E9',
        background: '#141218',
        backgroundElement: '#211F26',
        backgroundSelected: '#36343B',
        textSecondary: '#CAC4D0',
        success: '#6DD58C',
        successSoft: '#0F3A1D',
        danger: '#F2B8B5',
        dangerSoft: '#601410',
        warning: '#FFB95C',
        warningSoft: '#3F2D00',
        border: '#49454F',
      },
    },
    fuentes: {
      400: 'Outfit_400Regular',
      500: 'Outfit_500Medium',
      600: 'Outfit_600SemiBold',
      700: 'Outfit_700Bold',
      800: 'Outfit_800ExtraBold',
      titulo: 'Outfit_800ExtraBold',
    },
    titulo: { mayusculas: false, escala: 1, espaciado: -0.5 },
    extras: ['#FFD8E4', '#C4EED0', '#EADDFF'],
  },
  neon: {
    id: 'neon',
    nombre: 'Neón',
    descripcion: 'Negro con un acento lima eléctrico',
    modoNatural: 'dark',
    acento: '#C6FF00',
    acentos: [
      { name: 'Lima', value: '#C6FF00' },
      { name: 'Cian', value: '#00F0FF' },
      { name: 'Rosa', value: '#FF3D7F' },
      { name: 'Naranja', value: '#FF6B00' },
    ],
    paletas: {
      dark: {
        text: '#F2F2F2',
        background: '#050505',
        backgroundElement: '#111111',
        backgroundSelected: '#1F1F1F',
        textSecondary: '#9A9A9A',
        success: '#3DFF7A',
        successSoft: '#0F2A16',
        danger: '#FF3D5A',
        dangerSoft: '#3A0D16',
        warning: '#FFB020',
        warningSoft: '#3A2A08',
        border: '#262626',
      },
      light: {
        text: '#0A0A0A',
        background: '#F4F4F0',
        backgroundElement: '#FFFFFF',
        backgroundSelected: '#E6E6E0',
        textSecondary: '#55554F',
        success: '#1A8F3C',
        successSoft: '#DDF2E3',
        danger: '#D6203E',
        dangerSoft: '#FADDE2',
        warning: '#A86400',
        warningSoft: '#F6E7CC',
        border: '#DADAD2',
      },
    },
    fuentes: { ...SPACE_GROTESK, titulo: 'Anton_400Regular' },
    titulo: { mayusculas: true, escala: 1, espaciado: 0.3 },
    extras: ['#F2F2F2', '#262626'],
  },
  bento: {
    id: 'bento',
    nombre: 'Bento',
    descripcion: 'Baldosas de colores sobre negro',
    modoNatural: 'dark',
    acento: '#FF7A1A',
    acentos: [
      { name: 'Naranja', value: '#FF7A1A' },
      { name: 'Amarillo', value: '#FFC233' },
      { name: 'Violeta', value: '#B38BFA' },
      { name: 'Verde', value: '#2EE59D' },
    ],
    paletas: {
      dark: {
        text: '#F5F5F5',
        background: '#0E0E10',
        backgroundElement: '#1C1C20',
        backgroundSelected: '#27272A',
        textSecondary: '#A1A1AA',
        success: '#2EE59D',
        successSoft: '#0F3326',
        danger: '#FF5C5C',
        dangerSoft: '#3A1515',
        warning: '#FFC53D',
        warningSoft: '#3A2C0C',
        border: '#2A2A2E',
      },
      light: {
        text: '#0E0E10',
        background: '#F2F2F4',
        backgroundElement: '#FFFFFF',
        backgroundSelected: '#E4E4E7',
        textSecondary: '#52525B',
        success: '#0F9F6E',
        successSoft: '#D2F3E6',
        danger: '#DC3838',
        dangerSoft: '#FADCDC',
        warning: '#B86A00',
        warningSoft: '#F8E6C8',
        border: '#E4E4E7',
      },
    },
    fuentes: { ...SPACE_GROTESK, titulo: 'SpaceGrotesk_700Bold' },
    titulo: { mayusculas: false, escala: 0.95, espaciado: -0.5 },
    extras: ['#2B59FF', '#2EE59D'],
  },
  revista: {
    id: 'revista',
    nombre: 'Revista deportiva',
    descripcion: 'Papel, titulares enormes y filetes negros',
    modoNatural: 'light',
    acento: '#D94300',
    acentos: [
      { name: 'Naranja', value: '#D94300' },
      { name: 'Azul', value: '#0057D9' },
      { name: 'Rojo', value: '#C8102E' },
      { name: 'Verde', value: '#00804A' },
    ],
    paletas: {
      light: {
        text: '#111111',
        background: '#F4F1EC',
        backgroundElement: '#FFFFFF',
        backgroundSelected: '#E8E2D8',
        textSecondary: '#5C564C',
        success: '#1E8E3E',
        successSoft: '#DDF0E2',
        danger: '#C62828',
        dangerSoft: '#F8DEDE',
        warning: '#A85600',
        warningSoft: '#F6E5D2',
        border: '#D9D2C6',
      },
      dark: {
        text: '#F4F1EC',
        background: '#121110',
        backgroundElement: '#1C1B19',
        backgroundSelected: '#2A2825',
        textSecondary: '#A8A196',
        success: '#3DD17A',
        successSoft: '#143221',
        danger: '#FF6B5E',
        dangerSoft: '#3A1714',
        warning: '#FFB04D',
        warningSoft: '#3A2810',
        border: '#3A3631',
      },
    },
    fuentes: {
      400: 'BarlowCondensed_500Medium',
      500: 'BarlowCondensed_600SemiBold',
      600: 'BarlowCondensed_700Bold',
      700: 'BarlowCondensed_700Bold',
      800: 'BarlowCondensed_800ExtraBold',
      titulo: 'BebasNeue_400Regular',
    },
    titulo: { mayusculas: true, escala: 1.12, espaciado: 0.5 },
    extras: ['#111111'],
  },
};

export const DISENO_POR_DEFECTO: DisenoId = 'nemeus';
export const LISTA_DISENOS: Diseno[] = [DISENOS.nemeus, DISENOS.suizo, DISENOS.expresivo, DISENOS.neon, DISENOS.bento, DISENOS.revista];

export function esDiseno(v: string | null | undefined): v is DisenoId {
  return v != null && Object.prototype.hasOwnProperty.call(DISENOS, v);
}

/** El título de las cabeceras de pantalla (la barra de arriba de cada pantalla). */
export function tituloCabecera(d: Diseno): { fontFamily: string; fontSize: number } {
  switch (d.id) {
    case 'nemeus':
      return { fontFamily: d.fuentes.titulo, fontSize: 19 };
    case 'revista':
      return { fontFamily: d.fuentes.titulo, fontSize: 24 };
    case 'neon':
      return { fontFamily: d.fuentes.titulo, fontSize: 21 };
    case 'suizo':
      return { fontFamily: d.fuentes[800], fontSize: 18 };
    case 'expresivo':
      return { fontFamily: d.fuentes[700], fontSize: 20 };
    default:
      return { fontFamily: d.fuentes[700], fontSize: 17 };
  }
}

// ── Superficies ──────────────────────────────────────────────────────────────────────────────

/** Lo que cada diseño pinta a su manera: tarjetas, botón principal y fondo de pantalla. */
export interface Superficies {
  /** Las tarjetas grandes (la de hoy, las de cada pantalla). */
  tarjeta: ViewStyle;
  /** Las baldosas pequeñas (cifras, atajos). */
  tarjetaChica: ViewStyle;
  /** El fondo de las pantallas principales. */
  fondo: ViewStyle;
  /** El botón principal ("Empezar entrenamiento"). */
  boton: ViewStyle;
  botonTexto: TextStyle;
  /** Un fondo suave para botones redondos (el de ajustes del Inicio): en Expresivo, el tono del acento. */
  tonal: string;
}

/** @param acento el acento tal cual (para rellenos grandes, como el botón principal) */
export function superficies(d: Diseno, modo: Modo, p: Paleta, acento: string): Superficies {
  const oscuro = modo === 'dark';
  switch (d.id) {
    case 'nemeus':
      // La familia Dylancius: paneles sin bordes que se separan del negro solo por el tono, y una
      // píldora brasa con el texto oscuro.
      return {
        tarjeta: { backgroundColor: p.backgroundElement, borderRadius: 26 },
        tarjetaChica: { backgroundColor: oscuro ? p.backgroundSelected : p.backgroundElement, borderRadius: 20 },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: acento, borderRadius: 999, minHeight: 62 },
        botonTexto: {
          color: sobre(acento),
          fontFamily: d.fuentes.titulo,
          fontSize: 17,
          letterSpacing: 0.4,
          textTransform: 'uppercase',
        },
        tonal: oscuro ? p.backgroundSelected : p.backgroundElement,
      };
    case 'suizo':
      return {
        // La tarjeta grande es la propia página con un filete negro encima; las pequeñas, bloques grises.
        tarjeta: {
          backgroundColor: p.background,
          borderRadius: 0,
          borderTopWidth: 2,
          borderTopColor: p.text,
          paddingHorizontal: 0,
        },
        tarjetaChica: { backgroundColor: p.backgroundElement, borderRadius: 0 },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: acento, borderRadius: 0, minHeight: 60 },
        botonTexto: { color: sobre(acento), fontFamily: d.fuentes[700], fontSize: 18, letterSpacing: -0.3 },
        tonal: p.backgroundElement,
      };
    case 'expresivo': {
      // Botón: el acento en claro; en oscuro, su tono pastel con el texto en su tono profundo (como Material 3).
      const botonFondo = oscuro ? mezclar(acento, '#FFFFFF', 0.6) : acento;
      return {
        tarjeta: { backgroundColor: p.backgroundElement, borderRadius: 32, borderBottomLeftRadius: 10 },
        tarjetaChica: { backgroundColor: p.backgroundElement, borderRadius: 24 },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: botonFondo, borderRadius: 28, minHeight: 62 },
        botonTexto: {
          color: oscuro ? mezclar(acento, '#000000', 0.6) : sobre(acento),
          fontFamily: d.fuentes[700],
          fontSize: 18,
        },
        tonal: oscuro ? mezclar(acento, p.backgroundElement, 0.55) : mezclar(acento, p.background, 0.78),
      };
    }
    case 'neon':
      return {
        tarjeta: { backgroundColor: p.backgroundElement, borderRadius: 20, borderWidth: 1, borderColor: p.border },
        tarjetaChica: { backgroundColor: p.backgroundElement, borderRadius: 16, borderWidth: 1, borderColor: p.border },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: acento, borderRadius: 999, minHeight: 60 },
        botonTexto: {
          color: sobre(acento),
          fontFamily: d.fuentes.titulo,
          fontSize: 22,
          letterSpacing: 1,
          textTransform: 'uppercase',
        },
        tonal: p.backgroundElement,
      };
    case 'revista':
      return {
        tarjeta: {
          backgroundColor: p.backgroundElement,
          borderRadius: 0,
          borderTopWidth: 3,
          borderTopColor: p.text,
        },
        tarjetaChica: {
          backgroundColor: 'transparent',
          borderRadius: 0,
          borderTopWidth: 3,
          borderTopColor: p.text,
          paddingHorizontal: 0,
        },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: p.text, borderRadius: 0 },
        botonTexto: { color: p.background, fontFamily: d.fuentes.titulo, fontSize: 24, letterSpacing: 1.5, textTransform: 'uppercase' },
        tonal: p.backgroundElement,
      };
    case 'bento':
    default:
      return {
        tarjeta: { backgroundColor: p.backgroundElement, borderRadius: 26 },
        tarjetaChica: { backgroundColor: p.backgroundElement, borderRadius: 22 },
        fondo: { backgroundColor: p.background },
        boton: { backgroundColor: oscuro ? '#170A00' : p.text, borderRadius: 16 },
        botonTexto: { color: oscuro ? acento : acentoLegible(acento, p.text, 'dark'), fontFamily: d.fuentes[700], fontSize: 16 },
        tonal: p.backgroundElement,
      };
  }
}
