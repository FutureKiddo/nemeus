import { Ionicons } from '@expo/vector-icons';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { createExercise, getAllExercises, listMuscleGroups } from '@/db/queries';
import type { Exercise, Metric } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

const METRICS: { value: Metric; label: string }[] = [
  { value: 'reps', label: 'Repeticiones' },
  { value: 'seconds', label: 'Segundos' },
  { value: 'meters', label: 'Metros' },
];

interface ExercisePickerModalProps {
  visible: boolean;
  title?: string;
  /** Exercises already in the day — shown as "ya está" instead of being hidden. */
  alreadyIn?: number[];
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}

export function ExercisePickerModal({ visible, title, alreadyIn = [], onPick, onClose }: ExercisePickerModalProps) {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newGroup, setNewGroup] = useState('');
  const [newMetric, setNewMetric] = useState<Metric>('reps');

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setCreating(false);
    getAllExercises(db).then(setExercises);
    listMuscleGroups(db).then(setGroups);
  }, [db, visible]);

  const grouped = useMemo(() => {
    const q = normalize(query.trim());
    const filtered = q
      ? exercises.filter((e) => normalize(e.name).includes(q) || normalize(e.muscleGroup).includes(q))
      : exercises;
    const map = new Map<string, Exercise[]>();
    for (const e of filtered) map.set(e.muscleGroup, [...(map.get(e.muscleGroup) ?? []), e]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [exercises, query]);

  const startCreating = () => {
    setNewName(query.trim());
    setNewGroup('');
    setNewMetric('reps');
    setCreating(true);
  };

  const handleCreate = async () => {
    if (!newName.trim() || !newGroup.trim()) return;
    const exercise = await createExercise(db, { name: newName, muscleGroup: newGroup, metric: newMetric });
    onPick(exercise);
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, { backgroundColor: theme.background, borderColor: theme.border }]}>
          <View style={styles.headerRow}>
            <ThemedText type="smallBold" style={styles.title}>
              {creating ? 'Nuevo ejercicio' : (title ?? 'Añadir ejercicio')}
            </ThemedText>
            <Pressable onPress={creating ? () => setCreating(false) : onClose} hitSlop={10}>
              <Ionicons name={creating ? 'arrow-back' : 'close'} size={22} color={theme.textSecondary} />
            </Pressable>
          </View>

          {creating ? (
            <ScrollView contentContainerStyle={{ gap: Spacing.three }} keyboardShouldPersistTaps="handled">
              <View style={{ gap: Spacing.one }}>
                <ThemedText type="small" themeColor="textSecondary">
                  Nombre
                </ThemedText>
                <TextInput
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="Ej: Press en máquina Hammer"
                  placeholderTextColor={theme.textSecondary}
                  autoFocus
                  style={[styles.input, { color: theme.text, borderColor: theme.border }]}
                />
              </View>
              <View style={{ gap: Spacing.one }}>
                <ThemedText type="small" themeColor="textSecondary">
                  Grupo muscular
                </ThemedText>
                <View style={styles.chips}>
                  {groups.map((g) => (
                    <Pressable
                      key={g}
                      onPress={() => setNewGroup(g)}
                      style={[
                        styles.chip,
                        { backgroundColor: newGroup === g ? theme.primary : theme.backgroundElement },
                      ]}>
                      <ThemedText type="small" style={{ color: newGroup === g ? theme.background : theme.text, fontWeight: '600' }}>
                        {g}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={newGroup}
                  onChangeText={setNewGroup}
                  placeholder="…o escribe otro"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.input, { color: theme.text, borderColor: theme.border }]}
                />
              </View>
              <View style={{ gap: Spacing.one }}>
                <ThemedText type="small" themeColor="textSecondary">
                  Se mide en
                </ThemedText>
                <View style={styles.segment}>
                  {METRICS.map((m) => (
                    <Pressable
                      key={m.value}
                      onPress={() => setNewMetric(m.value)}
                      style={[
                        styles.segmentItem,
                        { backgroundColor: newMetric === m.value ? theme.primary : theme.backgroundElement },
                      ]}>
                      <ThemedText type="smallBold" style={{ color: newMetric === m.value ? theme.background : theme.text }}>
                        {m.label}
                      </ThemedText>
                    </Pressable>
                  ))}
                </View>
              </View>
              <Pressable
                onPress={handleCreate}
                disabled={!newName.trim() || !newGroup.trim()}
                style={[
                  styles.primaryButton,
                  { backgroundColor: theme.primary, opacity: !newName.trim() || !newGroup.trim() ? 0.4 : 1 },
                ]}>
                <ThemedText type="smallBold" themeColor="sobrePrimario">
                  Crear y añadir
                </ThemedText>
              </Pressable>
            </ScrollView>
          ) : (
            <>
              <View style={[styles.searchBar, { backgroundColor: theme.backgroundElement }]}>
                <Ionicons name="search" size={18} color={theme.textSecondary} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Buscar por nombre o músculo…"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.searchInput, { color: theme.text }]}
                />
                {query.length > 0 && (
                  <Pressable onPress={() => setQuery('')} hitSlop={8}>
                    <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
                  </Pressable>
                )}
              </View>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: Spacing.four }}>
                <Pressable onPress={startCreating} style={[styles.createRow, { borderColor: theme.primary }]}>
                  <Ionicons name="add-circle" size={20} color={theme.primary} />
                  <ThemedText type="smallBold" style={{ color: theme.primary, flex: 1 }}>
                    {query.trim() ? `Crear «${query.trim()}»` : 'Crear un ejercicio nuevo'}
                  </ThemedText>
                </Pressable>
                {grouped.map(([group, items]) => (
                  <View key={group} style={{ marginTop: Spacing.three }}>
                    <ThemedText type="small" themeColor="textSecondary" style={styles.groupLabel}>
                      {group.toUpperCase()}
                    </ThemedText>
                    {items.map((e) => {
                      const inDay = alreadyIn.includes(e.id);
                      return (
                        <Pressable
                          key={e.id}
                          onPress={() => onPick(e)}
                          style={({ pressed }) => [
                            styles.row,
                            { borderBottomColor: theme.border, opacity: pressed ? 0.6 : 1 },
                          ]}>
                          <ThemedText style={{ flex: 1 }}>{e.name}</ThemedText>
                          {inDay ? (
                            <ThemedText type="small" themeColor="textSecondary">
                              ya está
                            </ThemedText>
                          ) : (
                            <Ionicons name="add" size={20} color={theme.primary} />
                          )}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </ScrollView>
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    height: '88%',
    borderTopLeftRadius: Spacing.four,
    borderTopRightRadius: Spacing.four,
    borderWidth: StyleSheet.hairlineWidth,
    padding: Spacing.four,
    gap: Spacing.three,
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, lineHeight: 24 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: Spacing.three,
  },
  searchInput: { flex: 1, fontSize: 15 },
  createRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Spacing.three,
    borderWidth: 1,
    borderStyle: 'dashed',
  },
  groupLabel: { marginBottom: Spacing.one, letterSpacing: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontSize: 16,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  segment: { flexDirection: 'row', gap: 6 },
  segmentItem: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: Spacing.two },
  primaryButton: { paddingVertical: Spacing.three, borderRadius: Spacing.three, alignItems: 'center', marginTop: Spacing.two },
});
