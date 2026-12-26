/**
 * Los colores y las superficies del diseño elegido (Ajustes › Diseño), en su modo claro u oscuro
 * y con tu color de acento. Todas las pantallas sacan de aquí sus colores (por nombre, como
 * siempre: text, background, backgroundElement…) y, además, cómo pinta este diseño sus
 * tarjetas, su botón principal y el fondo.
 */

import { useMemo } from 'react';

import { acentoLegible, DISENO_POR_DEFECTO, DISENOS, sobre, superficies, type Modo } from '@/constants/disenos';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useSettings } from '@/state/SettingsContext';

export function useTheme() {
  const scheme = useColorScheme();
  const { accentColor, disenoId, themeMode } = useSettings();
  const diseno = DISENOS[disenoId] ?? DISENOS[DISENO_POR_DEFECTO];
  // «Como el diseño»: el modo con el que se pensó (también en la vista previa web, donde no se
  // puede cambiar el modo del sistema); si no, el que hayas elegido.
  const modo: Modo = themeMode === 'auto' ? diseno.modoNatural : scheme === 'dark' ? 'dark' : 'light';

  return useMemo(() => {
    const base = diseno.paletas[modo];
    // El acento como texto, legible sobre el fondo (el lima de Neón se oscurece en modo claro).
    const primary = acentoLegible(accentColor, base.background, modo);
    // Appending an alpha suffix to the accent (not a separately-tuned soft color per accent)
    // works for both modes because the blend is against whatever's already behind it.
    return {
      ...base,
      primary,
      primarySoft: `${primary}26`,
      /** El texto o icono que va encima de un fondo `primary` (blanco, o negro sobre el lima). */
      sobrePrimario: sobre(primary),
      /** Lo mismo encima de un fondo `success` (series hechas, días completados). */
      sobreExito: sobre(base.success),
      diseno,
      modo,
      ...superficies(diseno, modo, base, accentColor),
    };
  }, [diseno, modo, accentColor]);
}

export type Tema = ReturnType<typeof useTheme>;
