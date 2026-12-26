import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { openDatabaseAsync } from 'expo-sqlite';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  abrirApp,
  abrirFichaApp,
  avisarMudado,
  confirmarRecibido,
  descartarRecibido,
  deshacerMudado,
  entrenosGuardados,
  estaInstalada,
  infoNativa,
  marcarSaltado,
  recibirDeLaVieja,
  viejaNativa,
} from '../../modules/gym-widget/puente';
import { openDndAccessSettings, requestPinWidget } from '../../modules/gym-widget';
import { GlifoNemeus } from '@/components/nemeus/Glifo';
import { NOMBRE_BASE } from '@/utils/appInfo';
import {
  AJUSTES_QUE_NO_VIAJAN,
  PAQUETE_NUEVO,
  PAQUETE_VIEJO,
  decidirPuerta,
  explicarError,
  leerManifiesto,
  leerRecibido,
  pasosTrasMudanza,
  resumen,
  verificar,
  type Paso,
  type Puerta,
} from '@/utils/puenteCore';

// La puerta de la mudanza de paquete (ver src/utils/puenteCore.ts). Va ANTES de SQLiteProvider: la
// base no se abre hasta que se sabe qué app es esta y si hay que traer los datos de la vieja.
// Fuera de Android (vista previa web) no hay puente y la app abre directamente.
// Colores fijos de Nemeus: aquí todavía no hay ajustes (están dentro de la base).

const C = {
  fondo: '#000000',
  panel: '#141416',
  panel2: '#1C1C1F',
  texto: '#F5F5F7',
  suave: '#A1A1A6',
  brasa: '#FF7A45',
  sobreBrasa: '#170A04',
  bien: '#5BD38A',
  mal: '#FF6B6B',
};

type Fase = 'pregunta' | 'trayendo' | 'error' | 'hecho';

function calcularPuerta(): Puerta {
  const info = infoNativa();
  if (!info) return 'app';
  const entrenos = info.esPuente ? 0 : entrenosGuardados();
  return decidirPuerta({ ...info, mudadoA: info.mudadoA ?? null, entrenos }, info.esPuente ? null : viejaNativa());
}

export function PuertaMudanza({ children }: { children: ReactNode }) {
  // Se decide al montar, antes de pintar nada (todo son llamadas nativas cortas y síncronas).
  const [puerta, setPuerta] = useState<Puerta>(calcularPuerta);

  // En el puente viejo: si la nueva se trae los datos con esta abierta, al volver se cierra la app.
  useEffect(() => {
    if (!infoNativa()?.esPuente) return;
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active' && infoNativa()?.mudadoA) setPuerta('mudado');
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (puerta !== 'app') SplashScreen.hideAsync().catch(() => {});
  }, [puerta]);

  if (puerta === 'app') return <>{children}</>;
  if (puerta === 'mudado') return <YaMudado onVolver={() => setPuerta('app')} />;
  return <TraerDatos actualizarVieja={puerta === 'actualizarVieja'} onRecalcular={() => setPuerta(calcularPuerta())} onEntrar={() => setPuerta('app')} />;
}

/** En la app vieja, ya mudada: no se deja usar (los datos y la sesión de Tu casa ya son de la nueva). */
function YaMudado({ onVolver }: { onVolver: () => void }) {
  const info = infoNativa();
  const nuevaEsta = estaInstalada(PAQUETE_NUEVO);
  const fecha = info?.mudadoEn ? new Date(info.mudadoEn).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' }) : null;
  return (
    <Marco>
      <Cabeza titulo="YA USAS NEMEUS" />
      <Text style={s.texto}>
        Tus entrenos, tu rutina, tus fotos y tus ajustes están en la Nemeus nueva{fecha ? ` desde el ${fecha}` : ''}. Esta versión vieja
        ya no guarda nada ni se conecta con Tu casa ni con el PC, para que no se mezclen.
      </Text>
      {nuevaEsta ? (
        <>
          <Boton icono="arrow-forward" texto="Abrir Nemeus" onPress={() => abrirApp(PAQUETE_NUEVO)} />
          <Boton icono="trash-outline" texto="Desinstalar esta app" secundario onPress={() => abrirFichaApp(PAQUETE_VIEJO)} />
        </>
      ) : (
        <>
          <Text style={s.texto}>No encuentro la Nemeus nueva en el móvil. Si la has desinstalado, puedes volver a usar esta con los datos que tenía.</Text>
          <Boton
            icono="refresh"
            texto="Volver a usar esta"
            onPress={() => {
              deshacerMudado();
              onVolver();
            }}
          />
        </>
      )}
    </Marco>
  );
}

function TraerDatos({ actualizarVieja, onRecalcular, onEntrar }: { actualizarVieja: boolean; onRecalcular: () => void; onEntrar: () => void }) {
  const vieja = viejaNativa();
  const [fase, setFase] = useState<Fase>('pregunta');
  const [paso, setPaso] = useState('');
  const [problemas, setProblemas] = useState<string[]>([]);
  const [cuentas, setCuentas] = useState<ReturnType<typeof resumen> | null>(null);
  const [pasos, setPasos] = useState<Paso[]>([]);
  const [hechos, setHechos] = useState<Set<Paso>>(new Set());

  const empezarDeCero = useCallback(() => {
    Alert.alert('¿Empezar de cero?', 'Nemeus se abrirá sin tus entrenos de antes. Siguen en la app vieja: desde allí, Ajustes › «Exportar todo, con fotos», y aquí Ajustes › «Restaurar una copia» con ese .zip.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Empezar de cero',
        style: 'destructive',
        onPress: () => {
          marcarSaltado();
          onEntrar();
        },
      },
    ]);
  }, [onEntrar]);

  const traer = useCallback(async () => {
    setFase('trayendo');
    setProblemas([]);
    try {
      setPaso('Pidiendo una copia a la app vieja…');
      const llegado = await recibirDeLaVieja();
      setPaso('Comprobando que ha llegado todo…');
      const manifiesto = leerManifiesto(llegado.manifiesto);
      const recibido = leerRecibido(llegado.recibido);
      if (!manifiesto || !recibido) throw new Error('La app vieja ha mandado algo que no se entiende.');
      const fallos = verificar(manifiesto, recibido);
      if (fallos.length > 0) {
        await descartarRecibido().catch(() => {});
        setProblemas(fallos);
        setFase('error');
        return;
      }
      setPaso('Poniéndolo en su sitio…');
      await confirmarRecibido();

      // Lo que no viaja entre paquetes (ver AJUSTES_QUE_NO_VIAJAN), leído antes para saber qué pasos quedan.
      const db = await openDatabaseAsync(NOMBRE_BASE, { useNewConnection: true });
      let ajustes: Record<string, string> = {};
      try {
        const filas = await db.getAllAsync<{ key: string; value: string }>('SELECT key, value FROM app_settings');
        ajustes = Object.fromEntries(filas.map((f) => [f.key, f.value]));
        for (const clave of AJUSTES_QUE_NO_VIAJAN) await db.runAsync('UPDATE app_settings SET value = ? WHERE key = ?', '', clave);
        await db.runAsync(
          'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)',
          'mudanzaDesde',
          `${manifiesto.paquete} ${manifiesto.version} ${new Date().toISOString()}`
        );
      } finally {
        await db.closeAsync();
      }

      // La vieja deja de sincronizar desde ya. Si no contesta (la desinstaló), no pasa nada.
      await avisarMudado().catch(() => false);
      setCuentas(resumen(manifiesto));
      setPasos(pasosTrasMudanza(ajustes, estaInstalada(PAQUETE_VIEJO)));
      setFase('hecho');
    } catch (err) {
      await descartarRecibido().catch(() => {});
      setProblemas([explicarError(err)]);
      setFase('error');
    }
  }, []);

  const hacerPaso = (p: Paso) => {
    if (p === 'avisos') Notifications.requestPermissionsAsync().catch(() => {});
    else if (p === 'noMolestar') openDndAccessSettings();
    else if (p === 'widget') requestPinWidget();
    else if (p === 'desinstalar') abrirFichaApp(PAQUETE_VIEJO);
    setHechos((h) => new Set(h).add(p));
  };

  if (fase === 'hecho' && cuentas) {
    return (
      <Marco>
        <Cabeza titulo="YA ESTÁ" />
        <View style={s.cifras}>
          <Cifra valor={cuentas.entrenos} texto="entrenos" />
          <Cifra valor={cuentas.series} texto="series" />
          <Cifra valor={cuentas.fotos} texto="fotos" />
        </View>
        <Text style={s.texto}>Tu rutina, tus pesos y tus ajustes también, y siguen enlazados Tu casa y el PC.</Text>
        <Text style={s.subtitulo}>Te falta esto, porque va con cada app</Text>
        {pasos.map((p) => (
          <FilaPaso key={p} paso={p} hecho={hechos.has(p)} onPress={() => hacerPaso(p)} />
        ))}
        <Boton icono="arrow-forward" texto="Entrar en Nemeus" onPress={onEntrar} />
      </Marco>
    );
  }

  return (
    <Marco>
      <Cabeza titulo="TRAE TUS ENTRENOS" />
      {fase === 'trayendo' ? (
        <View style={s.cargando}>
          <ActivityIndicator size="large" color={C.brasa} />
          <Text style={s.texto}>{paso}</Text>
        </View>
      ) : actualizarVieja ? (
        <>
          <Text style={s.texto}>
            Tienes la Nemeus de antes{vieja?.version ? ` (versión ${vieja.version})` : ''}, pero todavía no sabe pasar sus datos. Instala
            encima de ella la «Nemeus 1.7.2»: se actualiza sin borrar nada. Luego vuelve aquí.
          </Text>
          <Boton icono="refresh" texto="Ya la he actualizado" onPress={onRecalcular} />
          <Boton icono="sparkles-outline" texto="Empezar de cero" secundario onPress={empezarDeCero} />
        </>
      ) : (
        <>
          <Text style={s.texto}>
            He encontrado tu Nemeus de antes{vieja?.version ? ` (versión ${vieja.version})` : ''}. Me traigo todo: entrenos, rutina,
            pesos, fotos de progreso y ajustes, también Tu casa y el enlace con el PC. La app vieja no se toca.
          </Text>
          {fase === 'error' && (
            <View style={s.problemas}>
              {problemas.map((p) => (
                <View key={p} style={s.fila}>
                  <Ionicons name="alert-circle" size={18} color={C.mal} />
                  <Text style={[s.texto, s.flex]}>{p}</Text>
                </View>
              ))}
              <Text style={s.nota}>No se ha cambiado nada: tus datos siguen en la app vieja.</Text>
              <Text style={s.nota}>
                Si vuelve a fallar: en la app vieja, Ajustes › «Exportar todo, con fotos». Aquí, «Empezar de cero» y luego Ajustes ›
                «Restaurar una copia» con ese .zip.
              </Text>
            </View>
          )}
          <Boton icono="download-outline" texto={fase === 'error' ? 'Probar otra vez' : 'Traer mis datos'} onPress={traer} />
          <Boton icono="sparkles-outline" texto="Empezar de cero" secundario onPress={empezarDeCero} />
        </>
      )}
    </Marco>
  );
}

const TEXTO_PASO: Record<Paso, { icono: keyof typeof Ionicons.glyphMap; texto: string; boton?: string }> = {
  avisos: { icono: 'notifications-outline', texto: 'Permitir los avisos del descanso', boton: 'Permitir' },
  noMolestar: { icono: 'moon-outline', texto: 'Dejar que Nemeus ponga No molestar al entrenar', boton: 'Abrir' },
  widget: { icono: 'apps-outline', texto: 'Poner el widget «Entrenamiento de hoy»', boton: 'Añadir' },
  carpeta: { icono: 'folder-outline', texto: 'Elegir otra vez la carpeta de la copia semanal, en Ajustes › Copia automática' },
  mercurio: { icono: 'color-palette-outline', texto: 'Volver a aplicar Mercurio en Theme Park, para el icono del león' },
  desinstalar: { icono: 'trash-outline', texto: 'Desinstalar la app vieja (Nemeus 1.7)', boton: 'Abrir' },
};

function FilaPaso({ paso, hecho, onPress }: { paso: Paso; hecho: boolean; onPress: () => void }) {
  const t = TEXTO_PASO[paso];
  return (
    <View style={s.paso}>
      <Ionicons name={hecho ? 'checkmark-circle' : t.icono} size={22} color={hecho ? C.bien : C.brasa} />
      <Text style={[s.texto, s.flex]}>{t.texto}</Text>
      {t.boton && !hecho && (
        <Pressable onPress={onPress} style={s.pastilla} accessibilityRole="button">
          <Text style={s.pastillaTexto}>{t.boton}</Text>
        </Pressable>
      )}
    </View>
  );
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <SafeAreaView style={s.marco}>
      <ScrollView contentContainerStyle={s.contenido}>{children}</ScrollView>
    </SafeAreaView>
  );
}

function Cabeza({ titulo }: { titulo: string }) {
  return (
    <View style={s.cabeza}>
      <GlifoNemeus size={44} color={C.brasa} />
      <Text style={s.titulo}>{titulo}</Text>
    </View>
  );
}

function Cifra({ valor, texto }: { valor: number; texto: string }) {
  return (
    <View style={s.cifra}>
      <Text style={s.cifraValor}>{valor.toLocaleString('es-ES')}</Text>
      <Text style={s.nota}>{texto}</Text>
    </View>
  );
}

function Boton({ icono, texto, onPress, secundario }: { icono: keyof typeof Ionicons.glyphMap; texto: string; onPress: () => void; secundario?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [s.boton, secundario && s.botonSecundario, pressed && { opacity: 0.8 }]}>
      <Ionicons name={icono} size={20} color={secundario ? C.texto : C.sobreBrasa} />
      <Text style={[s.botonTexto, secundario && { color: C.texto }]}>{texto}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  marco: { flex: 1, backgroundColor: C.fondo },
  contenido: { padding: 24, paddingTop: 40, gap: 16 },
  cabeza: { gap: 14, marginBottom: 6 },
  titulo: { color: C.texto, fontFamily: 'InterTight_800ExtraBold', fontSize: 40, lineHeight: 42, letterSpacing: -1 },
  subtitulo: { color: C.texto, fontFamily: 'Inter_700Bold', fontSize: 17, marginTop: 8 },
  texto: { color: C.suave, fontFamily: 'Inter_400Regular', fontSize: 16, lineHeight: 23 },
  nota: { color: C.suave, fontFamily: 'Inter_500Medium', fontSize: 13 },
  flex: { flex: 1 },
  fila: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  cargando: { alignItems: 'center', gap: 18, paddingVertical: 40 },
  problemas: { backgroundColor: C.panel, borderRadius: 22, padding: 18, gap: 12 },
  cifras: { flexDirection: 'row', gap: 10 },
  cifra: { flex: 1, backgroundColor: C.panel, borderRadius: 22, padding: 16, gap: 2 },
  cifraValor: { color: C.texto, fontFamily: 'InterTight_800ExtraBold', fontSize: 30 },
  paso: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.panel, borderRadius: 20, padding: 14 },
  pastilla: { backgroundColor: C.panel2, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pastillaTexto: { color: C.texto, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  boton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: C.brasa,
    borderRadius: 999,
    paddingVertical: 17,
    marginTop: 4,
  },
  botonSecundario: { backgroundColor: C.panel },
  botonTexto: { color: C.sobreBrasa, fontFamily: 'Inter_700Bold', fontSize: 17 },
});
