// Tests del enlace con Elysium Móvil, que dibuja los widgets de la familia: que el objeto Elysium
// sigue siendo el del contrato (docs/widgets-contrato.md de Elysium Móvil), que el
// receptor y los permisos están en el manifiesto y que la app manda y abre lo que toca.
// Solo lee archivos (el nativo se compila con Gradle). Run: node scripts/test-elysium.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const leer = (ruta) => readFileSync(ruta, 'utf8');
const KT = 'modules/gym-widget/android/src/main/java/expo/modules/gymwidget/';
// El contrato: ELYSIUM_CONTRATO, o si no ~/elysium-movil/docs. Si no está, esa comprobación se salta.
const CONTRATO = process.env.ELYSIUM_CONTRATO ?? join(homedir(), 'elysium-movil', 'docs', 'widgets-contrato.md');

let bien = 0;
function prueba(nombre, fn) {
  fn();
  bien++;
  console.log('  ok   ' + nombre);
}
const sinEspacios = (s) => s.replace(/\/\/[^\n]*/g, '').replace(/\s+/g, '');

prueba('el objeto Elysium es el del contrato, sin tocar', () => {
  const nuestro = leer(KT + 'Elysium.kt').match(/object Elysium \{[\s\S]*?\n\}\n/)?.[0];
  assert.ok(nuestro, 'falta object Elysium');
  if (!existsSync(CONTRATO)) {
    console.log('       (no está el contrato en este PC: solo se mira lo nuestro)');
  } else {
    const suyo = leer(CONTRATO).match(/```kotlin\n(object Elysium \{[\s\S]*?\n\})\n```/)?.[1];
    assert.ok(suyo, 'el contrato ya no trae object Elysium en el apartado 1');
    assert.equal(sinEspacios(nuestro), sinEspacios(suyo + '\n'));
  }
});
prueba('solo la Nemeus nueva manda, y lo mismo que guarda para su widget', () => {
  const datos = leer(KT + 'Elysium.kt');
  assert.ok(datos.includes('if (ctx.packageName != PuenteProvider.PAQUETE_NUEVO) return'));
  assert.ok(datos.includes('getSharedPreferences(GymWidgetProvider.PREFS') && datos.includes('getString(GymWidgetProvider.KEY'));
  const modulo = leer(KT + 'GymWidgetModule.kt');
  const update = modulo.slice(modulo.indexOf('Function("update")'), modulo.indexOf('Function("placedCount")'));
  assert.ok(update.indexOf('GymWidgetProvider.refreshAll(context)') < update.indexOf('DatosElysium.enviar(context, json)'));
});
prueba('el receptor solo hace caso a Elysium y vuelve a mandar al «PEDIR»', () => {
  const r = leer(KT + 'ReceptorElysium.kt');
  assert.ok(r.includes('quien?.creatorPackage != ELYSIUM) return'));
  assert.ok(r.includes('const val ELYSIUM = "com.nocheconfy.elysium"'));
  assert.ok(r.includes('PEDIR -> DatosElysium.enviarGuardado(ctx)'));
  assert.ok(/Build\.VERSION_CODES\.TIRAMISU[\s\S]*getParcelableExtra\("quien", PendingIntent::class\.java\)[\s\S]*getParcelableExtra\("quien"\)/.test(r));
});
prueba('manifiesto: receptor exportado con PEDIR y ORDEN, y Elysium visible', () => {
  const m = leer('modules/gym-widget/android/src/main/AndroidManifest.xml');
  const receptor = m.match(/<receiver\s+android:name="expo\.modules\.gymwidget\.ReceptorElysium"[\s\S]*?<\/receiver>/)?.[0];
  assert.ok(receptor, 'falta el receptor');
  assert.ok(receptor.includes('android:exported="true"'));
  assert.ok(receptor.includes('com.nocheconfy.elysium.PEDIR') && receptor.includes('com.nocheconfy.elysium.ORDEN'));
  assert.ok(/<queries>[\s\S]*<package android:name="com\.nocheconfy\.elysium" \/>[\s\S]*<\/queries>/.test(m));
  // El widget propio se queda hasta que Elysium tenga el suyo (contrato, apartado 5).
  assert.ok(m.includes('expo.modules.gymwidget.GymWidgetProvider'));
});
prueba('al tocar un widget de Elysium se abre el entreno de hoy o el inicio', () => {
  const modulo = leer(KT + 'GymWidgetModule.kt');
  for (const trozo of ['Function("pantallaPedida")', 'OnNewIntent { intent ->', '"elysium.pantalla"', 'intent.removeExtra(EXTRA_PANTALLA)', 'Events(EVENTO_PANTALLA)', '"onPantallaElysium"']) {
    assert.ok(modulo.includes(trozo), trozo);
  }
  const js = leer('modules/gym-widget/index.ts');
  assert.ok(js.includes("valor === 'entreno' || valor === 'inicio' ? valor : null"));
  assert.ok(js.includes("addListener?.('onPantallaElysium'"));
  const layout = leer('src/app/_layout.tsx');
  assert.ok(layout.includes("if (pantalla === 'entreno') router.navigate(`/workout/${todayISO()}`)"));
  assert.ok(layout.includes('<PantallaDeElysium />'));
  assert.ok(layout.includes('useRootNavigationState()?.key'));
});

console.log(`\n${bien} bien`);
