import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { RpeDot } from '@/components/RpeDot';
import { ThemedText } from '@/components/themed-text';
import { METRIC_LABEL, RPE_OPTIONS } from '@/constants/rpe';
import { Spacing } from '@/constants/theme';
import type { Metric, Rpe } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

interface SetLogModalProps {
  visible: boolean;
  title: string;
  metric: Metric;
  lastHint?: string | null;
  /** A line of guidance under the title (used by the drop set). */
  hint?: string | null;
  weightText: string;
  valueText: string;
  rpe: Rpe | null;
  noteText: string;
  onChangeWeight: (text: string) => void;
  onChangeValue: (text: string) => void;
  onChangeRpe: (rpe: Rpe | null) => void;
  onChangeNote: (text: string) => void;
  onConfirm: () => void;
  confirmLabel: string;
  onClose?: () => void;
  /**
   * False for body-weight exercises: the weight box is hidden behind an "añadir lastre" link
   * instead of being the first thing it asks for.
   */
  askWeight?: boolean;
}

export function SetLogModal({
  visible,
  title,
  metric,
  lastHint,
  hint,
  weightText,
  valueText,
  rpe,
  noteText,
  onChangeWeight,
  onChangeValue,
  onChangeRpe,
  onChangeNote,
  onConfirm,
  confirmLabel,
  onClose,
  askWeight = true,
}: SetLogModalProps) {
  const theme = useTheme();
  const metricInfo = METRIC_LABEL[metric];
  const [extraWeight, setExtraWeight] = useState(false);
  const showWeight = askWeight || extraWeight || (weightText !== '' && weightText !== '0');

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      onShow={() => setExtraWeight(false)}>
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <ThemedText type="subtitle" style={styles.title}>
            {title}
          </ThemedText>
          {hint && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.lastHint}>
              {hint}
            </ThemedText>
          )}
          {lastHint && (
            <ThemedText type="small" themeColor="textSecondary" style={styles.lastHint}>
              Última vez: {lastHint}
            </ThemedText>
          )}

          <View style={styles.inputsRow}>
            {showWeight && (
            <View style={styles.inputCol}>
              <ThemedText type="small" themeColor="textSecondary">
                Peso
              </ThemedText>
              <TextInput
                value={weightText}
                onChangeText={onChangeWeight}
                placeholder="kg"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                autoFocus={askWeight}
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {askWeight ? 'kg' : 'kg de lastre'}
              </ThemedText>
            </View>
            )}
            <View style={styles.inputCol}>
              <ThemedText type="small" themeColor="textSecondary">
                {metricInfo.field}
              </ThemedText>
              <TextInput
                value={valueText}
                onChangeText={onChangeValue}
                placeholder={metricInfo.placeholder}
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                autoFocus={!askWeight}
                style={[styles.input, { color: theme.text, borderColor: theme.border }]}
              />
              <ThemedText type="small" themeColor="textSecondary">
                {metricInfo.unit}
              </ThemedText>
            </View>
          </View>

          {!showWeight && (
            <Pressable onPress={() => setExtraWeight(true)} hitSlop={8} style={styles.extraWeightLink}>
              <ThemedText type="small" themeColor="primary">
                + Añadir lastre (si usaste peso)
              </ThemedText>
            </Pressable>
          )}

          <ThemedText type="small" themeColor="textSecondary" style={styles.rpeLabel}>
            ¿Cómo te sentiste?
          </ThemedText>
          <View style={styles.rpeRow}>
            {RPE_OPTIONS.map((opt) => (
              <Pressable
                key={opt.value}
                onPress={() => onChangeRpe(rpe === opt.value ? null : opt.value)}
                style={[
                  styles.rpeChip,
                  {
                    backgroundColor: rpe === opt.value ? theme.primarySoft : theme.backgroundElement,
                    borderColor: rpe === opt.value ? theme.primary : 'transparent',
                  },
                ]}>
                <RpeDot rpe={opt.value} size={7} />
                <ThemedText type="small" themeColor={rpe === opt.value ? 'primary' : 'textSecondary'} style={styles.rpeChipText}>
                  {opt.label}
                </ThemedText>
              </Pressable>
            ))}
          </View>

          <TextInput
            value={noteText}
            onChangeText={onChangeNote}
            placeholder="Nota (opcional): técnica, dolor, sensaciones..."
            placeholderTextColor={theme.textSecondary}
            multiline
            style={[styles.noteInput, { color: theme.text, borderColor: theme.border }]}
          />

          <Pressable onPress={onConfirm} style={[styles.confirmButton, { backgroundColor: theme.primary }]}>
            <ThemedText type="smallBold" themeColor="sobrePrimario">
              {confirmLabel}
            </ThemedText>
          </Pressable>
          {onClose && (
            <Pressable onPress={onClose} hitSlop={8} style={styles.cancelButton}>
              <ThemedText type="small" themeColor="textSecondary">
                Cancelar
              </ThemedText>
            </Pressable>
          )}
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
    marginBottom: 4,
  },
  lastHint: {
    marginBottom: 4,
  },
  extraWeightLink: {
    alignSelf: 'center',
    marginTop: -Spacing.one,
  },
  cancelButton: {
    alignSelf: 'center',
    paddingVertical: Spacing.one,
    marginTop: -Spacing.one,
  },
  inputsRow: {
    flexDirection: 'row',
    gap: Spacing.four,
    justifyContent: 'center',
  },
  inputCol: {
    alignItems: 'center',
    gap: 6,
  },
  input: {
    width: 90,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: 10,
    fontSize: 20,
    fontWeight: '700',
    textAlign: 'center',
  },
  rpeLabel: {
    marginTop: 4,
  },
  rpeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  rpeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Spacing.two,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  rpeChipText: {
    fontSize: 11,
  },
  noteInput: {
    marginTop: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 14,
    minHeight: 44,
    textAlignVertical: 'top',
  },
  confirmButton: {
    marginTop: Spacing.two,
    paddingVertical: Spacing.three,
    borderRadius: Spacing.three,
    alignItems: 'center',
  },
});
