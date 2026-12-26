import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

interface NextWeightModalProps {
  visible: boolean;
  weightText: string;
  /** Weight of the set just done, for the quick "+2,5 kg" buttons. */
  currentWeight?: number | null;
  onChangeWeight: (text: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

const STEPS = [1.25, 2.5, 5];

export function NextWeightModal({
  visible,
  weightText,
  currentWeight,
  onChangeWeight,
  onConfirm,
  onClose,
}: NextWeightModalProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ThemedText type="subtitle" style={styles.title}>
            ¿Qué peso vas a usar?
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.subtitle}>
            La siguiente serie empezará con este peso, y ajustamos el descanso según cómo te ha ido antes con él.
          </ThemedText>

          {currentWeight != null && currentWeight > 0 && (
            <View style={styles.stepsRow}>
              {STEPS.map((step) => {
                const value = String(Math.round((currentWeight + step) * 100) / 100).replace('.', ',');
                const selected = weightText.replace('.', ',') === value;
                return (
                  <Pressable
                    key={step}
                    onPress={() => onChangeWeight(value)}
                    style={[
                      styles.stepChip,
                      {
                        backgroundColor: selected ? theme.primarySoft : theme.backgroundElement,
                        borderColor: selected ? theme.primary : 'transparent',
                      },
                    ]}>
                    <ThemedText type="smallBold" themeColor={selected ? 'primary' : 'text'}>
                      +{String(step).replace('.', ',')} kg
                    </ThemedText>
                    <ThemedText type="small" themeColor="textSecondary">
                      {value}
                    </ThemedText>
                  </Pressable>
                );
              })}
            </View>
          )}

          <TextInput
            value={weightText}
            onChangeText={onChangeWeight}
            placeholder="kg"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            autoFocus
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />

          <Pressable onPress={onConfirm} style={[styles.confirmButton, { backgroundColor: theme.primary }]}>
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              Usar este peso
            </ThemedText>
          </Pressable>
          <Pressable onPress={onClose} hitSlop={8} style={styles.cancelButton}>
            <ThemedText type="small" themeColor="textSecondary">
              Cancelar
            </ThemedText>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  title: {
    marginBottom: 2,
  },
  subtitle: {
    marginBottom: 4,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  stepsRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  stepChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    borderRadius: Spacing.three,
    borderWidth: 1,
  },
  cancelButton: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
    marginTop: -Spacing.one,
  },
  confirmButton: {
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
});
