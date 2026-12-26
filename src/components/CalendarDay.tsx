import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { sobre } from '@/constants/disenos';
import type { WorkoutStatus } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

interface CalendarDayProps {
  day: number;
  status: WorkoutStatus | 'weekend' | 'future' | 'none';
  isToday: boolean;
  onPress?: () => void;
  onLongPress?: () => void;
  /** Nemeus: la letra de la rutina de ese día, debajo del número. */
  letra?: string;
}

export function CalendarDay({ day, status, isToday, onPress, onLongPress, letra }: CalendarDayProps) {
  const theme = useTheme();
  if (theme.diseno.id === 'nemeus') return <DiaNemeus day={day} status={status} isToday={isToday} onPress={onPress} onLongPress={onLongPress} letra={letra} />;

  let backgroundColor = 'transparent';
  let textColor: string = theme.text;
  let borderColor = 'transparent';
  // A past training day with nothing logged: a small red dot so it doesn't look like a rest day.
  let missed = false;

  switch (status) {
    case 'completed':
      backgroundColor = theme.success;
      textColor = theme.sobreExito;
      break;
    case 'enfermedad':
    case 'viaje':
    case 'personal':
      backgroundColor = theme.warningSoft;
      textColor = theme.warning;
      break;
    case 'descanso':
    case 'weekend':
      backgroundColor = theme.backgroundElement;
      textColor = theme.textSecondary;
      break;
    case 'future':
      backgroundColor = 'transparent';
      textColor = theme.textSecondary;
      borderColor = theme.border;
      break;
    case 'in_progress':
      backgroundColor = theme.primarySoft;
      textColor = theme.primary;
      break;
    default:
      backgroundColor = 'transparent';
      textColor = theme.text;
      borderColor = theme.border;
      missed = true;
  }

  return (
    <Pressable onPress={onPress} onLongPress={onLongPress} style={styles.wrapper}>
      <View
        style={[
          styles.cell,
          { backgroundColor, borderColor: isToday ? theme.primary : borderColor, borderWidth: isToday ? 2 : borderColor === 'transparent' ? 0 : StyleSheet.hairlineWidth },
        ]}>
        <ThemedText type="small" style={{ color: textColor, fontWeight: isToday ? '800' : '500' }}>
          {day}
        </ThemedText>
        {missed && !isToday && <View style={[styles.missedDot, { backgroundColor: theme.danger }]} />}
      </View>
    </Pressable>
  );
}

/**
 * El día del calendario de Nemeus: hecho = panel claro, hoy = brasa, lo que toca = panel oscuro,
 * libre = solo el número. Sin bordes (la familia de Elysium separa por el tono).
 */
function DiaNemeus({ day, status, isToday, onPress, onLongPress, letra }: CalendarDayProps) {
  const theme = useTheme();
  const brasa = theme.boton.backgroundColor as string;
  const oscuro = theme.modo === 'dark';
  let fondo: string = theme.backgroundElement;
  let tinta: string = theme.text;
  let tintaLetra: string = theme.textSecondary;
  let punto: string | null = null;
  switch (status) {
    case 'completed':
      fondo = oscuro ? '#4A4A50' : '#C9C9CF';
      tintaLetra = theme.text;
      break;
    case 'enfermedad':
    case 'viaje':
    case 'personal':
      fondo = theme.warningSoft;
      tinta = theme.warning;
      tintaLetra = theme.warning;
      break;
    case 'descanso':
    case 'weekend':
      fondo = 'transparent';
      tinta = theme.textSecondary;
      break;
    case 'in_progress':
      fondo = theme.primarySoft;
      tinta = theme.primary;
      break;
    case 'future':
      break;
    default:
      // Un día de entreno pasado sin nada: más apagado y con un punto.
      fondo = oscuro ? '#0E0E10' : theme.backgroundSelected;
      tinta = theme.textSecondary;
      punto = theme.danger;
  }
  if (isToday && status !== 'completed') {
    fondo = brasa;
    tinta = sobre(brasa);
    tintaLetra = tinta;
    punto = null;
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${day}${isToday ? ', hoy' : ''}${status === 'completed' ? ', hecho' : status === 'none' ? ', sin entrenar' : ''}`}
      style={({ pressed }) => [styles.wrapper, { padding: 3, transform: [{ scale: pressed ? 0.92 : 1 }] }]}>
      <View style={[styles.cell, { backgroundColor: fondo, borderRadius: 14, gap: 0 }]}>
        <ThemedText style={{ color: tinta, fontSize: 15, lineHeight: 18, fontFamily: theme.diseno.fuentes[800] }}>{day}</ThemedText>
        {!!letra && status !== 'weekend' && status !== 'descanso' && (
          <ThemedText style={{ color: tintaLetra, fontSize: 9, lineHeight: 11, fontFamily: theme.diseno.fuentes[700] }}>{letra}</ThemedText>
        )}
        {punto && <View style={[styles.missedDot, { backgroundColor: punto, bottom: undefined, top: 6, right: 6 }]} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    padding: 3,
  },
  cell: {
    flex: 1,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  missedDot: {
    position: 'absolute',
    bottom: 6,
    width: 5,
    height: 5,
    borderRadius: 3,
  },
});
