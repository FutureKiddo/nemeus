import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedStackScreen } from '@/components/ThemedStackScreen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { getAllExercises } from '@/db/queries';
import type { Exercise } from '@/db/types';
import { useRestBarSpace } from '@/components/RestTimerBar';
import { useTheme } from '@/hooks/use-theme';

function normalize(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, ''); // strip accents so "biceps" matches "bíceps"
}

export default function BuscarEjercicioScreen() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const restBarSpace = useRestBarSpace();
  const router = useRouter();

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [query, setQuery] = useState('');

  useFocusEffect(
    useCallback(() => {
      getAllExercises(db).then(setExercises);
    }, [db])
  );

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return exercises;
    return exercises.filter(
      (e) => normalize(e.name).includes(q) || normalize(e.muscleGroup).includes(q)
    );
  }, [exercises, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, Exercise[]>();
    for (const e of filtered) {
      const list = map.get(e.muscleGroup) ?? [];
      list.push(e);
      map.set(e.muscleGroup, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  return (
    <ThemedView style={styles.fill}>
      <ThemedStackScreen options={{ title: 'Buscar ejercicio' }} />
      <SafeAreaView style={styles.fill} edges={['bottom']}>
        <View style={styles.searchBar}>
          <Ionicons name="search" size={18} color={theme.textSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Nombre o grupo muscular…"
            placeholderTextColor={theme.textSecondary}
            autoFocus
            style={[styles.searchInput, { color: theme.text }]}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={theme.textSecondary} />
            </Pressable>
          )}
        </View>

        <FlatList
          data={grouped}
          keyExtractor={([group]) => group}
          contentContainerStyle={[styles.list, { paddingBottom: Spacing.six + restBarSpace }]}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <ThemedText themeColor="textSecondary" style={styles.empty}>
              Ningún ejercicio coincide con "{query}"
            </ThemedText>
          }
          renderItem={({ item: [group, items] }) => (
            <View style={styles.group}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.groupLabel}>
                {group.toUpperCase()}
              </ThemedText>
              {items.map((e) => (
                <Pressable
                  key={e.key}
                  onPress={() => router.push(`/exercise/${e.key}`)}
                  style={[styles.row, { borderBottomColor: theme.border }]}>
                  <ThemedText>{e.name}</ThemedText>
                  <Ionicons name="chevron-forward" size={16} color={theme.textSecondary} />
                </Pressable>
              ))}
            </View>
          )}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginHorizontal: Spacing.four,
    marginTop: Spacing.three,
    marginBottom: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    borderRadius: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#8884',
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  list: {
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.six,
  },
  empty: {
    textAlign: 'center',
    marginTop: Spacing.six,
  },
  group: {
    marginBottom: Spacing.three,
  },
  groupLabel: {
    marginBottom: Spacing.one,
    letterSpacing: 0.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.two,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
