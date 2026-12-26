import { Modal, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { IconCircle } from '@/components/IconCircle';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { formatClock } from '@/utils/dates';

interface ExerciseCompleteModalProps {
  visible: boolean;
  exerciseName: string;
  /** Today's sets in one line, e.g. "25,5 kg × 8 · 9 · 10". */
  summary?: string | null;
  /** Rest still running before the next exercise (null once it's over). */
  restSeconds?: number | null;
  notes: string;
  onChangeNotes: (text: string) => void;
  onContinue: () => void;
}

export function ExerciseCompleteModal({
  visible,
  exerciseName,
  summary,
  restSeconds,
  notes,
  onChangeNotes,
  onContinue,
}: ExerciseCompleteModalProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <IconCircle name="checkmark-done" color={theme.success} background={theme.successSoft} size={64} />
          <ThemedText type="subtitle" style={styles.title}>
            ¡Ey, has terminado {exerciseName}!
          </ThemedText>
          {summary ? (
            <View style={[styles.summaryPill, { backgroundColor: theme.backgroundElement }]}>
              <ThemedText type="smallBold">{summary}</ThemedText>
            </View>
          ) : null}
          {restSeconds != null && restSeconds > 0 ? (
            <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
              Descansa {formatClock(restSeconds)} antes del siguiente ejercicio. El contador sigue abajo.
            </ThemedText>
          ) : null}
          <ThemedText themeColor="textSecondary" style={styles.subtitle}>
            Apunta algo si quieres recordarlo para la próxima vez.
          </ThemedText>

          <TextInput
            value={notes}
            onChangeText={onChangeNotes}
            placeholder="Ej: me costó más por la izquierda, o probar con menos peso..."
            placeholderTextColor={theme.textSecondary}
            multiline
            style={[
              styles.notesInput,
              { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement },
            ]}
          />

          <Pressable onPress={onContinue} style={[styles.continueButton, { backgroundColor: theme.primary }]}>
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              Continuar
            </ThemedText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.6)',
    padding: Spacing.four,
  },
  card: {
    width: '100%',
    borderRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    gap: Spacing.two,
    alignItems: 'center',
  },
  summaryPill: {
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
    marginBottom: Spacing.two,
  },
  notesInput: {
    width: '100%',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.three,
    padding: Spacing.three,
    minHeight: 70,
    textAlignVertical: 'top',
    fontSize: 15,
  },
  continueButton: {
    width: '100%',
    marginTop: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
});
