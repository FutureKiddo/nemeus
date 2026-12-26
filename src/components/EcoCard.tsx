import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { getEcoStatus, salirDeEco, syncEco, unirseEco, type EcoStatus } from '@/utils/eco';

function cuando(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hhmm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  return d.toDateString() === new Date().toDateString() ? `hoy a las ${hhmm}` : `${d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}, ${hhmm}`;
}

/**
 * Ajustes › «Tu casa»: join the shared home of Glaux, Kosmia and Elysium (over the internet, not
 * only the home Wi-Fi). After each workout the gym habit is marked there.
 */
export function EcoCard() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [status, setStatus] = useState<EcoStatus | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'join' | 'send' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    getEcoStatus(db).then(setStatus).catch(() => {});
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const join = async () => {
    if (busy) return;
    setBusy('join');
    setError(null);
    try {
      const problem = await unirseEco(db, code);
      if (problem) setError(problem);
      else setCode('');
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const send = async () => {
    if (busy) return;
    setBusy('send');
    try {
      await syncEco(db);
    } finally {
      setBusy(null);
      refresh();
    }
  };

  const leave = () => {
    Alert.alert('Salir de la casa', 'Glaux y Kosmia dejarán de enterarse de tus entrenos. Para volver, pide un código nuevo en Glaux.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: async () => {
          await salirDeEco(db);
          refresh();
        },
      },
    ]);
  };

  if (!status) return null;

  if (!status.conectado) {
    return (
      <View style={{ gap: Spacing.two }}>
        <View style={styles.head}>
          <View style={[styles.icon, { backgroundColor: theme.primarySoft }]}>
            <Ionicons name="home-outline" size={17} color={theme.primary} />
          </View>
          <View style={{ flex: 1, gap: 1 }}>
            <ThemedText type="smallBold">Unirse a tu casa</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              Al terminar un entreno se marca el gimnasio en Glaux y en Kosmia, estés donde estés.
            </ThemedText>
          </View>
        </View>
        <ThemedText type="small" themeColor="textSecondary">En Glaux: Ajustes › Tus apps conectadas › Conectar otra app. Escribe aquí el código de 8 letras.</ThemedText>
        <View style={styles.inputRow}>
          <TextInput
            value={code}
            onChangeText={(t) => {
              setCode(t);
              if (error) setError(null);
            }}
            placeholder="ABCD2345"
            placeholderTextColor={theme.textSecondary}
            autoCorrect={false}
            autoCapitalize="characters"
            returnKeyType="go"
            onSubmitEditing={join}
            style={[styles.input, { color: theme.text, borderColor: theme.border }]}
          />
          <Pressable
            onPress={join}
            disabled={busy != null || code.trim().length === 0}
            accessibilityLabel="Unirse"
            style={[styles.go, { backgroundColor: theme.primary, opacity: code.trim().length === 0 ? 0.45 : 1 }]}>
            {busy === 'join' ? <ActivityIndicator size="small" color={theme.sobrePrimario} /> : <Ionicons name="arrow-forward" size={20} color={theme.sobrePrimario} />}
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

  return (
    <View style={{ gap: Spacing.two }}>
      <View style={styles.head}>
        <View style={[styles.icon, { backgroundColor: status.error ? theme.warningSoft : theme.successSoft }]}>
          <Ionicons name={status.error ? 'cloud-offline-outline' : 'checkmark-circle'} size={18} color={status.error ? theme.warning : theme.success} />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <ThemedText type="smallBold">En tu casa como «{status.nombre}»</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {status.ultimaVez ? `Última vez: ${cuando(status.ultimaVez)}` : 'Aún no se ha enviado nada.'}
            {status.enCola > 0 ? ` · ${status.enCola} esperando` : ''}
          </ThemedText>
        </View>
      </View>
      {status.error && (
        <ThemedText type="small" style={{ color: theme.warning }}>
          {status.error}
        </ThemedText>
      )}
      <View style={styles.actions}>
        <Pressable onPress={send} disabled={busy != null} style={({ pressed }) => [styles.action, { backgroundColor: theme.backgroundSelected, opacity: pressed || busy ? 0.6 : 1 }]}>
          {busy === 'send' ? <ActivityIndicator size="small" color={theme.primary} /> : <Ionicons name="sync-outline" size={16} color={theme.primary} />}
          <ThemedText type="smallBold">Enviar ahora</ThemedText>
        </Pressable>
        <Pressable onPress={leave} disabled={busy != null} style={({ pressed }) => [styles.action, { backgroundColor: theme.backgroundSelected, opacity: pressed ? 0.6 : 1 }]}>
          <Ionicons name="exit-outline" size={16} color={theme.danger} />
          <ThemedText type="smallBold">Salir</ThemedText>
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
    letterSpacing: 2,
  },
  go: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, borderRadius: 999 },
});
