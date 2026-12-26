import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  describeElysiumError,
  forgetElysium,
  getElysiumStatus,
  pairWithElysium,
  syncToElysium,
  type ElysiumStatus,
} from '@/utils/elysiumSync';

/** "hoy a las 18:02", "ayer a las 9:15", "12 nov., 18:02". */
function whenSent(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hhmm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date();
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return `hoy a las ${hhmm}`;
  if (d.toDateString() === yesterday.toDateString()) return `ayer a las ${hhmm}`;
  return `${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}, ${hhmm}`;
}

/**
 * Ajustes › Elysium (PC): pair with Elysium on the PC by typing the code it shows; once paired, when
 * the last state arrived, "Enviar ahora" and "Olvidar el PC".
 */
export function ElysiumCard() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [status, setStatus] = useState<ElysiumStatus | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'pair' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    getElysiumStatus(db).then(setStatus).catch(() => {});
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const handlePair = async () => {
    if (busy) return;
    setBusy('pair');
    setError(null);
    try {
      const problem = await pairWithElysium(db, code);
      if (problem) setError(problem);
      else setCode('');
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const handleSend = async () => {
    if (busy) return;
    setBusy('send');
    try {
      await syncToElysium(db);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const handleForget = () => {
    Alert.alert('Olvidar el PC', 'Elysium dejará de recibir tus entrenos. Para volver a enlazarlo, pide un código nuevo en Elysium.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Olvidar',
        style: 'destructive',
        onPress: async () => {
          await forgetElysium(db);
          refresh();
        },
      },
    ]);
  };

  if (!status) return null;

  if (!status.linked) {
    return (
      <View style={{ gap: Spacing.two }}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="desktop-outline" size={17} color={theme.primary} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <ThemedText type="smallBold">Enlazar con Elysium</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Tus días de gym salen en el calendario del PC, tu racha en un widget y, al terminar, se marca «Ir al gym» en Glaux.
            </ThemedText>
          </View>
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          En Elysium del PC: Conexiones › Nemeus › Enlazar. Escribe aquí el código que sale (mantén pulsado para pegarlo). El móvil y el PC tienen que estar en la misma Wi-Fi.
        </ThemedText>
        <View style={styles.inputRow}>
          <TextInput
            value={code}
            onChangeText={(t) => {
              setCode(t);
              if (error) setError(null);
            }}
            placeholder="192.168.0.18:47740 · 650 206"
            placeholderTextColor={theme.textSecondary}
            keyboardType="numbers-and-punctuation"
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="go"
            onSubmitEditing={handlePair}
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <Pressable
            onPress={handlePair}
            disabled={busy != null || code.trim().length === 0}
            accessibilityLabel="Enlazar"
            style={[styles.go, { backgroundColor: theme.primary, opacity: code.trim().length === 0 ? 0.45 : 1 }]}>
            {busy === 'pair' ? <ActivityIndicator size="small" color={theme.sobrePrimario} /> : <Ionicons name="link-outline" size={20} color={theme.sobrePrimario} />}
          </Pressable>
        </View>
        {error && (
          <ThemedText type="small" style={{ color: theme.danger }}>
            {error}
          </ThemedText>
        )}
      </View>
    );
  }

  const problem = describeElysiumError(status.lastError);
  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: problem ? theme.warningSoft : theme.successSoft }]}>
          <Ionicons
            name={problem ? 'cloud-offline-outline' : 'checkmark-circle'}
            size={18}
            color={problem ? theme.warning : theme.success}
          />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <ThemedText type="smallBold">Enlazado con {status.pc || 'tu PC'}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {status.lastSent ? `Último envío: ${whenSent(status.lastSent)}` : 'Aún no se ha enviado nada.'} Se manda solo al terminar un entreno y al abrir o cerrar la app.
          </ThemedText>
        </View>
      </View>
      {problem && (
        <ThemedText type="small" style={{ color: theme.warning }}>
          {problem}
        </ThemedText>
      )}
      <View style={styles.actions}>
        <Pressable
          onPress={handleSend}
          disabled={busy != null}
          style={({ pressed }) => [styles.action, { backgroundColor: theme.backgroundSelected, opacity: pressed || busy ? 0.6 : 1 }]}>
          {busy === 'send' ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Ionicons name="send-outline" size={16} color={theme.primary} />
          )}
          <ThemedText type="smallBold">Enviar ahora</ThemedText>
        </Pressable>
        <Pressable
          onPress={handleForget}
          disabled={busy != null}
          style={({ pressed }) => [styles.action, { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 }]}>
          <Ionicons name="unlink-outline" size={16} color={theme.danger} />
          <ThemedText type="smallBold">Olvidar el PC</ThemedText>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  icon: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontSize: 15,
  },
  go: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: 999,
  },
});
