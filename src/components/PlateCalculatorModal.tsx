import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { getSetting, setSetting } from '@/db/queries';
import { useTheme } from '@/hooks/use-theme';
import { BAR_OPTIONS, PLATE_COLOR, PLATES, platesPerSide } from '@/utils/plates';

function fmt(n: number) {
  return String(Math.round(n * 100) / 100).replace('.', ',');
}

/** "What do I put on the bar?" — plates per side for a total weight, drawn like the real thing. */
export function PlateCalculatorModal({
  visible,
  initialWeight,
  onClose,
}: {
  visible: boolean;
  initialWeight: number | null;
  onClose: () => void;
}) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [weightText, setWeightText] = useState('');
  const [bar, setBar] = useState<number>(20);

  // Each time it opens: the weight it was opened with, and the bar chosen last time.
  const handleShow = () => {
    setWeightText(initialWeight != null && initialWeight > 0 ? fmt(initialWeight) : '');
    getSetting(db, 'barWeight')
      .then((v) => {
        const n = Number(v);
        if (v != null && BAR_OPTIONS.includes(n as (typeof BAR_OPTIONS)[number])) setBar(n);
      })
      .catch(() => {});
  };

  const chooseBar = (b: number) => {
    setBar(b);
    setSetting(db, 'barWeight', String(b)).catch(() => {});
  };

  const total = parseFloat(weightText.replace(',', '.'));
  const valid = !Number.isNaN(total) && total > 0;
  const { plates, leftover } = valid ? platesPerSide(total, bar) : { plates: [], leftover: 0 };
  const tooLight = valid && total < bar;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onShow={handleShow}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <ThemedText type="subtitle">Discos</ThemedText>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.inputRow}>
            <TextInput
              value={weightText}
              onChangeText={setWeightText}
              placeholder="Peso total"
              placeholderTextColor={theme.textSecondary}
              keyboardType="decimal-pad"
              selectTextOnFocus
              style={[styles.input, { color: theme.text, borderColor: theme.border }]}
            />
            <ThemedText themeColor="textSecondary">kg en total</ThemedText>
          </View>

          <ThemedText type="small" themeColor="textSecondary">
            Barra
          </ThemedText>
          <View style={styles.barRow}>
            {BAR_OPTIONS.map((b) => (
              <Pressable
                key={b}
                onPress={() => chooseBar(b)}
                style={[styles.barChip, { backgroundColor: bar === b ? theme.primary : theme.backgroundElement }]}>
                <ThemedText type="small" style={{ color: bar === b ? theme.sobrePrimario : theme.text, fontWeight: '700' }}>
                  {b === 0 ? 'Sin barra' : `${b} kg`}
                </ThemedText>
              </Pressable>
            ))}
          </View>

          {/* Half a bar: the sleeve with the plates in order, heaviest against the collar. */}
          <View style={[styles.drawing, { backgroundColor: theme.backgroundElement }]}>
            {valid && !tooLight ? (
              <>
                <View style={[styles.sleeveStop, { backgroundColor: theme.textSecondary }]} />
                {plates.map((p, i) => (
                  <View
                    key={`${p}-${i}`}
                    style={[
                      styles.plate,
                      {
                        height: 34 + (p / PLATES[0]) * 70,
                        backgroundColor: PLATE_COLOR[p],
                        borderColor: theme.border,
                      },
                    ]}
                  />
                ))}
                <View style={[styles.sleeve, { backgroundColor: theme.textSecondary }]} />
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                {tooLight ? `Menos que la barra (${bar} kg)` : 'Escribe el peso total'}
              </ThemedText>
            )}
          </View>

          {valid && !tooLight && (
            <View style={{ gap: 4 }}>
              <ThemedText type="smallBold">
                {plates.length === 0 ? 'Solo la barra' : `Por cada lado: ${plates.map(fmt).join(' + ')} kg`}
              </ThemedText>
              {leftover > 0 && (
                <ThemedText type="small" themeColor="warning">
                  Sobran {fmt(leftover)} kg que no se pueden poner con discos normales: quedaría en {fmt(total - leftover)} kg.
                </ThemedText>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    paddingBottom: Spacing.five,
    gap: Spacing.three,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  input: {
    width: 120,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingVertical: 10,
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
  },
  barRow: { flexDirection: 'row', gap: Spacing.two },
  barChip: { flex: 1, alignItems: 'center', paddingVertical: Spacing.two, borderRadius: Spacing.two },
  drawing: {
    height: 130,
    borderRadius: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: Spacing.three,
  },
  sleeveStop: { width: 8, height: 46, borderRadius: 2 },
  plate: { width: 16, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth },
  sleeve: { width: 40, height: 12, borderRadius: 2 },
});
