import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { addProgressPhoto, deleteProgressPhoto, listBodyWeights, listProgressPhotos } from '@/db/queries';
import type { PhotoPose, ProgressPhoto } from '@/db/types';
import { useTheme } from '@/hooks/use-theme';
import { formatHuman, todayISO } from '@/utils/dates';
import {
  OPACIDADES,
  REFERENCIA_ETIQUETA,
  diasEntre,
  diferenciaPeso,
  parejaPara,
  referenciasDisponibles,
  siguienteOpacidad,
  type Referencia,
} from '@/utils/photoCompare';
import { captureProgressPhoto, deletePhotoFile, photoUri, type PhotoSource } from '@/utils/progressPhotos';

const POSE_LABEL: Record<PhotoPose, string> = { frente: 'Frente', lado: 'Lado', espalda: 'Espalda' };


/** Progress photos: take/pick, browse, and compare the first and the latest of the same pose. */
export function ProgressPhotosCard() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null);
  const [comparing, setComparing] = useState(false);
  const [comparePose, setComparePose] = useState<PhotoPose | 'todas'>('frente');
  const [modo, setModo] = useState<'lado' | 'fantasma'>('lado');
  const [referencia, setReferencia] = useState<Referencia>('primera');
  const [opacidad, setOpacidad] = useState<number>(OPACIDADES[1]);
  const [pesos, setPesos] = useState<{ date: string; weight: number }[]>([]);

  const load = useCallback(async () => {
    setPhotos(await listProgressPhotos(db));
    setPesos(await listBodyWeights(db, 400).catch(() => []));
  }, [db]);

  useEffect(() => {
    load().catch((err) => console.warn('No se pudo cargar', err));
  }, [load]);

  const savePhoto = async (source: PhotoSource) => {
    try {
      const fileName = await captureProgressPhoto(source);
      if (fileName === 'sin_permiso') {
        Alert.alert('Sin permiso de cámara', 'Actívalo en los ajustes del móvil para poder hacer fotos desde la app.');
        return;
      }
      if (!fileName) return;
      const store = async (pose: PhotoPose | null) => {
        await addProgressPhoto(db, { date: todayISO(), fileName, pose });
        load();
      };
      Alert.alert('¿Qué foto es?', 'Así podrás comparar fotos de la misma postura.', [
        { text: 'Frente', onPress: () => store('frente') },
        { text: 'Lado', onPress: () => store('lado') },
        { text: 'Espalda', onPress: () => store('espalda') },
      ]);
    } catch (err) {
      console.warn('Progress photo failed', err);
      Alert.alert('No se ha podido guardar la foto', err instanceof Error ? err.message : String(err));
    }
  };

  const handleAdd = () => {
    Alert.alert('Nueva foto de progreso', 'Mejor con la misma luz, ropa y postura cada vez.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Galería', onPress: () => savePhoto('gallery') },
      { text: 'Cámara', onPress: () => savePhoto('camera') },
    ]);
  };

  const handleDelete = (photo: ProgressPhoto) => {
    Alert.alert('Borrar foto', '¿Seguro? No se puede deshacer.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Borrar',
        style: 'destructive',
        onPress: async () => {
          await deleteProgressPhoto(db, photo.id);
          deletePhotoFile(photo.fileName);
          setViewing(null);
          load();
        },
      },
    ]);
  };

  const referencias = useMemo(() => referenciasDisponibles(photos, comparePose), [photos, comparePose]);
  const refUsada: Referencia = referencias.includes(referencia) ? referencia : (referencias[0] ?? 'anterior');
  const comparePair = useMemo(() => {
    const p = parejaPara(photos, comparePose, refUsada);
    return p ? { before: p.antes, after: p.ahora } : null;
  }, [photos, comparePose, refUsada]);
  const peso = comparePair ? diferenciaPeso(comparePair.before.date, comparePair.after.date, pesos) : null;

  const posesWithPairs = (['frente', 'lado', 'espalda'] as PhotoPose[]).filter(
    (pose) => photos.filter((p) => p.pose === pose).length >= 2
  );

  const openCompare = () => {
    setComparePose(posesWithPairs[0] ?? 'todas');
    setComparing(true);
  };

  return (
    <View style={[styles.card, theme.tarjeta]}>
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">Fotos de progreso</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {photos.length === 0
              ? 'Lo que la báscula no cuenta'
              : `${photos.length} foto${photos.length === 1 ? '' : 's'} · última ${formatHuman(photos[0].date)}`}
          </ThemedText>
        </View>
        {photos.length >= 2 && (
          <Pressable onPress={openCompare} style={[styles.smallButton, { backgroundColor: theme.backgroundSelected }]}>
            <Ionicons name="git-compare-outline" size={15} color={theme.text} />
            <ThemedText type="small" style={{ fontWeight: '700' }}>
              Comparar
            </ThemedText>
          </Pressable>
        )}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbs}>
        <Pressable onPress={handleAdd} style={[styles.addThumb, { borderColor: theme.primary }]}>
          <Ionicons name="camera" size={24} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, fontWeight: '700' }}>
            Añadir
          </ThemedText>
        </Pressable>
        {photos.map((p) => (
          <Pressable key={p.id} onPress={() => setViewing(p)} style={styles.thumbWrap}>
            <Image source={{ uri: photoUri(p.fileName) }} style={styles.thumb} contentFit="cover" transition={150} />
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {formatHuman(p.date)}
            </ThemedText>
          </Pressable>
        ))}
      </ScrollView>

      <Modal visible={viewing != null} animationType="fade" onRequestClose={() => setViewing(null)}>
        <SafeAreaView style={styles.viewer}>
          <View style={styles.viewerBar}>
            <Pressable onPress={() => setViewing(null)} hitSlop={10}>
              <Ionicons name="close" size={28} color="#fff" />
            </Pressable>
            <ThemedText type="smallBold" style={{ color: '#fff' }}>
              {viewing ? `${formatHuman(viewing.date)}${viewing.pose ? ` · ${POSE_LABEL[viewing.pose]}` : ''}` : ''}
            </ThemedText>
            <Pressable onPress={() => viewing && handleDelete(viewing)} hitSlop={10}>
              <Ionicons name="trash-outline" size={24} color="#fff" />
            </Pressable>
          </View>
          {viewing && <Image source={{ uri: photoUri(viewing.fileName) }} style={styles.viewerImage} contentFit="contain" />}
        </SafeAreaView>
      </Modal>

      <Modal visible={comparing} animationType="slide" onRequestClose={() => setComparing(false)}>
        <SafeAreaView style={styles.viewer}>
          <View style={styles.viewerBar}>
            <Pressable onPress={() => setComparing(false)} hitSlop={10}>
              <Ionicons name="close" size={28} color="#fff" />
            </Pressable>
            <ThemedText type="smallBold" style={{ color: '#fff' }}>
              Antes y ahora
            </ThemedText>
            <View style={{ width: 28 }} />
          </View>
          <View style={styles.poseRow}>
            {[...posesWithPairs, 'todas' as const].map((pose) => (
              <Pressable
                key={pose}
                onPress={() => setComparePose(pose)}
                style={[styles.poseChip, { backgroundColor: comparePose === pose ? theme.primary : '#ffffff22' }]}>
                <ThemedText type="small" style={{ color: '#fff', fontWeight: '700' }}>
                  {pose === 'todas' ? 'Todas' : POSE_LABEL[pose]}
                </ThemedText>
              </Pressable>
            ))}
          </View>
          <View style={styles.poseRow}>
            {(['lado', 'fantasma'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setModo(m)}
                style={[styles.poseChip, { backgroundColor: modo === m ? '#fff' : '#ffffff22' }]}>
                <ThemedText type="small" style={{ color: modo === m ? '#000' : '#fff', fontWeight: '700' }}>
                  {m === 'lado' ? 'Lado a lado' : 'Fantasma'}
                </ThemedText>
              </Pressable>
            ))}
          </View>
          {referencias.length > 1 && (
            <View style={styles.poseRow}>
              {referencias.map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setReferencia(r)}
                  style={[styles.poseChip, { backgroundColor: refUsada === r ? '#ffffff44' : 'transparent' }]}>
                  <ThemedText type="small" style={{ color: '#fff' }}>
                    {REFERENCIA_ETIQUETA[r]}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          )}
          {comparePair && modo === 'fantasma' ? (
            <>
              {/* La foto de referencia encima, translúcida: tocar cambia cuánto se ve. */}
              <Pressable onPress={() => setOpacidad((o) => siguienteOpacidad(o))} style={styles.ghostWrap} accessibilityLabel="Cambiar la transparencia">
                <Image source={{ uri: photoUri(comparePair.after.fileName) }} style={styles.ghostImage} contentFit="cover" />
                <Image
                  source={{ uri: photoUri(comparePair.before.fileName) }}
                  style={[styles.ghostImage, StyleSheet.absoluteFill, { opacity: opacidad }]}
                  contentFit="cover"
                />
              </Pressable>
              <ThemedText style={styles.compareGap}>
                {formatHuman(comparePair.before.date)} sobre {formatHuman(comparePair.after.date)} · {diasEntre(comparePair.before.date, comparePair.after.date)} días
                {peso ? ` · ${peso}` : ''}
              </ThemedText>
              <ThemedText type="small" style={{ color: '#ffffffaa', textAlign: 'center' }}>
                Toca la foto para ver más o menos la de antes ({Math.round(opacidad * 100)} %)
              </ThemedText>
            </>
          ) : comparePair ? (
            <>
              <View style={styles.compareRow}>
                {[comparePair.before, comparePair.after].map((p, i) => (
                  <View key={p.id} style={styles.compareCol}>
                    <Image source={{ uri: photoUri(p.fileName) }} style={styles.compareImage} contentFit="cover" />
                    <ThemedText type="smallBold" style={{ color: '#fff' }}>
                      {i === 0 ? 'Antes' : 'Ahora'}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: '#ffffffaa' }}>
                      {formatHuman(p.date)}
                    </ThemedText>
                  </View>
                ))}
              </View>
              <ThemedText style={styles.compareGap}>
                {diasEntre(comparePair.before.date, comparePair.after.date)} días de diferencia{peso ? ` · ${peso}` : ''}
              </ThemedText>
            </>
          ) : (
            <ThemedText style={styles.compareGap}>Hace falta al menos dos fotos de esta postura.</ThemedText>
          )}
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Spacing.three, padding: Spacing.three, gap: Spacing.three },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  smallButton: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999 },
  thumbs: { gap: Spacing.two },
  addThumb: {
    width: 84,
    height: 112,
    borderRadius: Spacing.three,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  thumbWrap: { width: 84, gap: 4 },
  thumb: { width: 84, height: 112, borderRadius: Spacing.three, backgroundColor: '#222' },
  viewer: { flex: 1, backgroundColor: '#000' },
  viewerBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: Spacing.three },
  viewerImage: { flex: 1 },
  poseRow: { flexDirection: 'row', justifyContent: 'center', gap: Spacing.two, marginBottom: Spacing.three },
  poseChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999 },
  compareRow: { flexDirection: 'row', gap: Spacing.two, paddingHorizontal: Spacing.two },
  compareCol: { flex: 1, alignItems: 'center', gap: 4 },
  compareImage: { width: '100%', aspectRatio: 3 / 4, borderRadius: Spacing.three, backgroundColor: '#222' },
  compareGap: { color: '#fff', textAlign: 'center', marginTop: Spacing.four },
  ghostWrap: { marginHorizontal: Spacing.three, aspectRatio: 3 / 4, borderRadius: Spacing.three, overflow: 'hidden', backgroundColor: '#222' },
  ghostImage: { width: '100%', height: '100%' },
});
