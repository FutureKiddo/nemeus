// Tests de la mudanza de paquete (el de antes → com.nocheconfy.nemeus):
// la lógica pura de src/utils/puenteCore.ts, más comprobaciones de que el código nativo, Gradle y
// los manifiestos dicen lo mismo que esa lógica (nombres de base, paquetes, autoridad, pasos).
// Se transpila con el TypeScript del proyecto y corre en Node, sin móvil. Run: node scripts/test-puente.mjs
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const dir = mkdtempSync(join(tmpdir(), 'nemeus-puente-'));
async function cargar(ruta) {
  const js = ts.transpileModule(readFileSync(ruta, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const f = join(dir, ruta.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs'));
  writeFileSync(f, js);
  return import(pathToFileURL(f).href);
}
const leer = (ruta) => readFileSync(ruta, 'utf8');

const p = await cargar('src/utils/puenteCore.ts');
const claves = await cargar('src/utils/clavesRenombradas.ts');
const paqueteViejoEjemplo = 'com.example.legacy';

let bien = 0;
function prueba(nombre, fn) {
  fn();
  bien++;
  console.log('  ok   ' + nombre);
}

const nueva = { paquete: p.PAQUETE_NUEVO, version: '2.0.0', esPuente: false, mudadoA: null, entrenos: 0, saltado: false };
const puente = { paquete: paqueteViejoEjemplo, version: '1.7.2', esPuente: true, mudadoA: null, entrenos: 0, saltado: false };
const viejaConPuente = { instalada: true, version: '1.7.2', puente: true };
const viejaSinPuente = { instalada: true, version: '1.6.1', puente: false };
const sinVieja = { instalada: false, version: null, puente: false };

console.log('puerta (qué se enseña al abrir)');
prueba('la nueva, recién instalada, con la vieja 1.7.2: trae los datos', () => {
  assert.equal(p.decidirPuerta(nueva, viejaConPuente), 'traer');
});
prueba('la nueva con una vieja sin puente: primero hay que actualizar la vieja', () => {
  assert.equal(p.decidirPuerta(nueva, viejaSinPuente), 'actualizarVieja');
});
prueba('la nueva sin vieja, con entrenos ya, o tras «Empezar de cero»: abre la app', () => {
  assert.equal(p.decidirPuerta(nueva, sinVieja), 'app');
  assert.equal(p.decidirPuerta(nueva, null), 'app');
  assert.equal(p.decidirPuerta({ ...nueva, entrenos: 64 }, viejaConPuente), 'app');
  assert.equal(p.decidirPuerta({ ...nueva, saltado: true }, viejaConPuente), 'app');
});
prueba('el puente viejo funciona normal hasta que se muda; luego se bloquea', () => {
  assert.equal(p.decidirPuerta(puente, null), 'app');
  assert.equal(p.decidirPuerta({ ...puente, mudadoA: p.PAQUETE_NUEVO }, null), 'mudado');
});

const manifiesto = {
  puente: 1,
  paquete: paqueteViejoEjemplo,
  version: '1.7.2',
  base: { nombre: 'gymtracker.db', bytes: 1_204_224, tablas: { workouts: 64, sets: 1204, body_weight: 31, progress_photos: 9, app_settings: 40, __user_version: 19 } },
  fotos: [
    { nombre: 'foto_2026-11-01_frente.jpg', bytes: 812_345 },
    { nombre: 'foto_2026-12-01_frente.jpg', bytes: 790_001 },
  ],
};
const recibidoBien = { bytes: 1_204_224, comprobacion: 'ok', tablas: { ...manifiesto.base.tablas }, fotos: manifiesto.fotos.map((f) => ({ ...f })) };

console.log('comprobación de lo recibido');
prueba('si todo cuadra no hay problemas', () => {
  assert.deepEqual(p.verificar(manifiesto, recibidoBien), []);
});
prueba('una tabla con menos filas, la base corta o dañada: no se acepta', () => {
  const menos = { ...recibidoBien, tablas: { ...recibidoBien.tablas, sets: 1100 } };
  assert.deepEqual(p.verificar(manifiesto, menos), ['No cuadran series: 1100 de 1204.']);
  const corta = { ...recibidoBien, bytes: 4096 };
  assert.match(p.verificar(manifiesto, corta)[0], /incompleta/);
  const danada = { ...recibidoBien, comprobacion: '*** in database main *** Page 3 is never used' };
  assert.match(p.verificar(manifiesto, danada)[0], /no está sana/);
  const otraVersion = { ...recibidoBien, tablas: { ...recibidoBien.tablas, __user_version: 18 } };
  assert.deepEqual(p.verificar(manifiesto, otraVersion), ['No cuadran versión de la base: 18 de 19.']);
});
prueba('una tabla que no ha llegado cuenta como 0', () => {
  const { body_weight, ...resto } = recibidoBien.tablas;
  assert.equal(body_weight, 31);
  assert.deepEqual(p.verificar(manifiesto, { ...recibidoBien, tablas: resto }), ['No cuadran pesos: 0 de 31.']);
});
prueba('fotos que faltan o llegan a medias', () => {
  assert.deepEqual(p.verificar(manifiesto, { ...recibidoBien, fotos: [recibidoBien.fotos[0]] }), ['Falta una foto de progreso.']);
  assert.deepEqual(p.verificar(manifiesto, { ...recibidoBien, fotos: [{ ...recibidoBien.fotos[0], bytes: 10 }] }), ['Faltan 2 fotos de progreso.']);
});
prueba('un puente de otra versión que no se entiende', () => {
  assert.match(p.verificar({ ...manifiesto, puente: 0 }, recibidoBien)[0], /no entiende/);
});
prueba('el JSON de lo nativo: se lee o da null si está roto', () => {
  assert.equal(p.leerManifiesto(JSON.stringify(manifiesto)).base.tablas.workouts, 64);
  assert.equal(p.leerManifiesto('{"puente":1}'), null);
  assert.equal(p.leerManifiesto('no es json'), null);
  assert.equal(p.leerRecibido(JSON.stringify(recibidoBien)).comprobacion, 'ok');
  assert.equal(p.leerRecibido('{}'), null);
});
prueba('el resumen para «Ya está»', () => {
  assert.deepEqual(p.resumen(manifiesto), { entrenos: 64, series: 1204, pesos: 31, fotos: 2 });
});

console.log('después de la mudanza');
prueba('los pasos según lo que tenía la vieja', () => {
  assert.deepEqual(p.pasosTrasMudanza({ dndDuringWorkout: '1', autoBackupFolder: 'content://x' }, true), [
    'avisos', 'noMolestar', 'widget', 'carpeta', 'mercurio', 'desinstalar',
  ]);
  assert.deepEqual(p.pasosTrasMudanza({ dndDuringWorkout: '', autoBackupFolder: '' }, false), ['avisos', 'widget', 'mercurio']);
});
prueba('lo que no viaja: la carpeta de copias y la marca de No molestar', () => {
  assert.deepEqual([...p.AJUSTES_QUE_NO_VIAJAN], ['autoBackupFolder', 'dndSetByApp']);
  // Y esas claves existen de verdad en el código que las usa.
  assert.match(leer('src/utils/autoBackup.ts'), /'autoBackupFolder'/);
  assert.match(leer('src/state/workoutFocus.ts'), /'dndSetByApp'/);
  assert.match(leer('src/state/workoutFocus.ts'), /'dndDuringWorkout'/);
});
prueba('copias automáticas: las nuevas y las de antes', () => {
  assert.equal(p.esCopiaAutomatica('nemeus_auto_2027-01-03.db'), true);
  assert.equal(p.esCopiaAutomatica('gymtracker_auto_2026-12-20.db'), true);
  assert.equal(p.esCopiaAutomatica('nemeus_copia_2026-12-20.db'), false); // las manuales no se borran
  assert.equal(p.esCopiaAutomatica('foto.jpg'), false);
});
prueba('errores de lo nativo en una frase', () => {
  assert.match(p.explicarError(new Error('Solo una app con la misma firma')), /misma descarga/);
  assert.match(p.explicarError(new Error(`Failed to find provider info for ${paqueteViejoEjemplo}.puente`)), /no contesta/);
  assert.match(p.explicarError(new Error('Nemeus ya tiene entrenos: no se traen encima.')), /ya tiene entrenos/);
  assert.equal(p.explicarError(new Error('')), 'No se ha podido traer.');
});

console.log('ajustes con el nombre de antes (Cristal → Elysium)');
prueba('las claves viejas del PC pasan a elysium* y se borran', () => {
  const plan = claves.planDeConversion({ cristalEndpoint: '192.168.0.18:47740', cristalKey: 'k1', cristalPc: 'TORRE', cristalLastSent: '2026-12-24T20:00:00Z', cristalLastError: '', disenoId: 'nemeus' });
  assert.deepEqual(plan.poner, [
    ['elysiumEndpoint', '192.168.0.18:47740'],
    ['elysiumKey', 'k1'],
    ['elysiumPc', 'TORRE'],
    ['elysiumLastSent', '2026-12-24T20:00:00Z'],
  ]);
  assert.deepEqual(plan.borrar, ['cristalEndpoint', 'cristalKey', 'cristalPc', 'cristalLastSent', 'cristalLastError']);
});
prueba('si la nueva ya tiene valor manda la nueva; sin claves viejas no se hace nada', () => {
  const plan = claves.planDeConversion({ cristalKey: 'vieja', elysiumKey: 'nueva' });
  assert.deepEqual(plan, { poner: [], borrar: ['cristalKey'] });
  assert.deepEqual(claves.planDeConversion({ elysiumKey: 'nueva' }), { poner: [], borrar: [] });
  assert.deepEqual(claves.planDeConversion({}), { poner: [], borrar: [] });
});
prueba('el enlace con el PC solo usa las claves nuevas, y la conversión va al abrir la base', () => {
  const sync = leer('src/utils/elysiumSync.ts');
  for (const [viejo, nuevo] of claves.CLAVES_RENOMBRADAS) {
    assert.ok(sync.includes(`'${nuevo}'`), nuevo);
    assert.ok(!sync.includes(`'${viejo}'`), viejo);
  }
  const layout = leer('src/app/_layout.tsx');
  assert.ok(layout.indexOf('convertirClavesViejas(db)') > layout.indexOf('migrateDbIfNeeded(db)'));
  assert.ok(!existsSync('src/utils/cristalSync.ts') && !existsSync('src/components/CristalCard.tsx'));
});

console.log('lo nativo y la compilación dicen lo mismo');
const kt = leer('modules/gym-widget/android/src/main/java/expo/modules/gymwidget/PuenteProvider.kt');
const ktModulo = leer('modules/gym-widget/android/src/main/java/expo/modules/gymwidget/PuenteModule.kt');
const gradle = leer('android/app/build.gradle');
const manifiestoModulo = leer('modules/gym-widget/android/src/main/AndroidManifest.xml');
/** El paquete viejo va en base64 (no se lee tal cual en el repo): lo que dice un archivo, ya decodificado. */
function base64De(texto, patron, donde) {
  const m = texto.match(patron);
  assert.ok(m, `no está el paquete viejo en base64 en ${donde}`);
  return Buffer.from(m[1], 'base64').toString('utf8');
}
const paqueteViejo = base64De(gradle, /def paqueteViejo = new String\('([A-Za-z0-9+/=]+)'\.decodeBase64\(\), 'UTF-8'\)/, 'build.gradle');
prueba('el identificador antiguo solo se suministra al APK puente', () => {
  assert.match(paqueteViejo, /^com\.[a-z]+\.gymtracker$/);
  assert.match(gradle, /paqueteViejo: nemeusViejo \? paqueteViejo : ''/);
  assert.ok(!leer('src/utils/puenteCore.ts').includes('PAQUETE_VIEJO'));
  assert.ok(!kt.includes('PAQUETE_VIEJO:'));
  assert.ok(manifiestoModulo.includes('android:authorities="com.nocheconfy.nemeus.puente-viejo"'));
});
prueba('paquetes y nombres de base iguales en Kotlin y en TypeScript', () => {
  assert.ok(kt.includes(`PAQUETE_NUEVO = "${p.PAQUETE_NUEVO}"`));
  assert.ok(kt.includes(`BASE_NUEVA = "${p.BASE_NUEVA}"`));
  assert.ok(kt.includes(`BASE_VIEJA = "${p.BASE_VIEJA}"`));
  // Cada app sirve SU base, elegida por su paquete (no la primera que encuentre).
  assert.match(kt, /if \(esPuente\(context\)\) BASE_VIEJA else BASE_NUEVA/);
  assert.match(ktModulo, /PuenteProvider\.BASE_NUEVA \+ "\.puente"/);
});
prueba('el proveedor comprueba la firma en cada entrada y solo deja leer', () => {
  assert.equal((kt.match(/comprobarQuienPide\(\)/g) ?? []).length, 3); // definición + call + openFile
  assert.match(kt, /checkSignatures\(ctx\.packageName, quien\) != PackageManager\.SIGNATURE_MATCH/);
  assert.match(kt, /if \(mode != "r"\) throw SecurityException/);
  assert.match(kt, /nombreSeguro\(partes\[1\]\)/);
});
prueba('una foto con un nombre raro no sale de su carpeta', () => {
  const re = new RegExp(kt.match(/Regex\("(.+?)"\)/)[1].replace(/\\\\/g, '\\'));
  assert.equal(re.test('foto_2026-12-01_frente.jpg'), true);
  assert.equal(re.test('../SQLite/gymtracker.db'), false);
  assert.equal(re.test('a/b.jpg'), false);
});
prueba('Gradle: por defecto la nueva, con -PnemeusViejo el puente 1.7.2 con las mismas clases', () => {
  assert.match(gradle, /def paqueteApp = nemeusViejo \? paqueteViejo : 'com\.nocheconfy\.nemeus'/);
  assert.match(gradle, /namespace 'com\.nocheconfy\.nemeus'/);
  // El autolinking de Expo saca de aquí el paquete de BuildConfig con esta expresión: si no lo encuentra
  // (p. ej. «namespace unaVariable»), genera «.BuildConfig» y Java no compila.
  assert.equal(gradle.match(/namespace\s*[=]*\s*["'](.+?)["']/)?.[1], p.PAQUETE_NUEVO);
  assert.match(gradle, /applicationId paqueteApp/);
  assert.match(gradle, /versionName nemeusViejo \? "1\.7\.2" : "2\.0\.0"/);
  assert.match(gradle, /versionCode nemeusViejo \? 14 : 15/);
  assert.match(gradle, /paqueteViejo: nemeusViejo \? paqueteViejo : ''/);
  assert.ok(!/srcDirs/.test(gradle), 'ya no hay una carpeta de código por app');
  for (const clase of ['MainActivity', 'MainApplication'])
    assert.match(leer(`android/app/src/main/java/com/nocheconfy/nemeus/${clase}.kt`), /^package com\.nocheconfy\.nemeus$/m);
  assert.ok(!existsSync('android/app/src/viejo/java') && !existsSync('android/app/src/nuevo'));
});
prueba('el puente conserva el componente del icono de antes con un alias', () => {
  assert.match(gradle, /if \(nemeusViejo\) variant\.sources\.manifests\.addStaticManifestFile\('src\/viejo\/AndroidManifest\.xml'\)/);
  const principal = leer('android/app/src/main/AndroidManifest.xml');
  const puente = leer('android/app/src/viejo/AndroidManifest.xml');
  const LANZADOR = String.raw`<intent-filter>\s*<action android:name="android\.intent\.action\.MAIN"/>\s*<category android:name="android\.intent\.category\.LAUNCHER"/>\s*</intent-filter>`;
  // La nueva: el lanzador es la actividad de verdad, com.nocheconfy.nemeus/.MainActivity.
  assert.match(principal, new RegExp(String.raw`<activity android:name="\.MainActivity"[^>]*>\s*` + LANZADOR));
  // El puente: la actividad deja de salir en el lanzador y sale el alias <paquete viejo>.MainActivity.
  assert.match(puente, /<activity android:name="\.MainActivity" tools:node="merge">\s*<intent-filter tools:node="remove">\s*<action android:name="android\.intent\.action\.MAIN"\/>\s*<category android:name="android\.intent\.category\.LAUNCHER"\/>/);
  assert.match(puente, new RegExp(String.raw`<activity-alias\s+android:name="\$\{applicationId\}\.MainActivity"\s+android:targetActivity="com\.nocheconfy\.nemeus\.MainActivity"\s+android:exported="true">\s*` + LANZADOR));
});
prueba('la firma no está en el repo y git deja fuera las llaves', () => {
  const props = leer('android/gradle.properties');
  assert.ok(!/UPLOAD_(STORE|KEY)_PASSWORD\s*=/.test(props), 'contraseñas en android/gradle.properties');
  const gradle = leer('android/app/build.gradle');
  assert.ok(gradle.includes("findProperty('NEMEUS_UPLOAD_STORE_FILE')") && !gradle.includes('MYAPP_'));
  const ignorar = leer('.gitignore').split(/\r?\n/);
  assert.ok(!ignorar.includes('/android'), 'android/ tiene que subirse');
  for (const regla of ['*.jks', '*.keystore', 'android/app/release.keystore', 'android/app/build/', 'android/local.properties', 'credentials.json'])
    assert.ok(ignorar.includes(regla), regla);
  assert.ok(!ignorar.some((r) => r.startsWith('!') && /keystore|jks/.test(r)));
});
prueba('app.json, el manifiesto y el proveedor con los nombres nuevos', () => {
  const app = JSON.parse(leer('app.json')).expo;
  assert.equal(app.android.package, p.PAQUETE_NUEVO);
  assert.equal(app.slug, 'nemeus');
  assert.equal(app.scheme, 'nemeus');
  const gradle = leer('android/app/build.gradle');
  assert.ok(/esquemaApp: nemeusViejo \? 'gymtrackerapp' : 'nemeus'/.test(gradle), 'el puente no abre nemeus://');
  assert.ok(/esquemaDev: nemeusViejo \? 'exp\+gym-tracker-app' : 'exp\+nemeus'/.test(gradle));
  const manifiestoApp = leer('android/app/src/main/AndroidManifest.xml');
  assert.ok(manifiestoApp.includes('android:scheme="${esquemaApp}"') && manifiestoApp.includes('android:scheme="${esquemaDev}"'));
  assert.match(manifiestoModulo, /android:authorities="\$\{autoridadPuente\}"/);
  assert.ok(manifiestoModulo.includes('<provider android:authorities="com.nocheconfy.nemeus.puente-viejo" />'), 'la nueva localiza el puente sin su package id');
  assert.ok(manifiestoModulo.includes('<data android:scheme="gymtrackerapp" />'), 'la nueva localiza la instalación antigua por su enlace');
  assert.match(manifiestoModulo, new RegExp(`<package android:name="${p.PAQUETE_NUEVO.replace(/\./g, '\\.')}"`));
  assert.ok(!leer('android/app/src/main/AndroidManifest.xml').includes('gymtrackerapp'));
  assert.match(JSON.parse(leer('modules/gym-widget/expo-module.config.json')).android.modules.join(','), /PuenteModule/);
});

console.log('lo que se publica');
/** Los archivos que subiría git (respeta .gitignore). Sin git, se recorre la carpeta saltando lo generado. */
function archivosPublicables() {
  const fuera = (r) => /^(\.claude|\.vscode)\//.test(r);
  try {
    const salida = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    return salida.split('\0').filter((r) => r && !fuera(r) && existsSync(r));
  } catch {
    const saltar = new Set(['node_modules', '.git', '.expo', 'build', '.gradle', '.kotlin', '.cxx', 'credentials', 'dist', 'web-build']);
    const lista = [];
    const recorrer = (carpeta) => {
      for (const e of readdirSync(carpeta, { withFileTypes: true })) {
        const r = carpeta === '.' ? e.name : `${carpeta}/${e.name}`;
        if (e.isDirectory()) { if (!saltar.has(e.name) && !fuera(r + '/')) recorrer(r); }
        else if (!/\.(keystore|jks)$|^credentials\.json$|local\.properties$/.test(e.name)) lista.push(r);
      }
    };
    recorrer('.');
    return lista;
  }
}
prueba('el nombre del paquete viejo no se lee en ningún archivo publicado', () => {
  const nombre = paqueteViejo.split('.')[1]; // solo aparece en el APK puente, no en la fuente que lleva la 2.0
  const archivos = archivosPublicables();
  assert.ok(archivos.length > 100 && archivos.includes('android/app/build.gradle'), 'no se ha encontrado el proyecto');
  const conNombre = archivos.filter((r) => readFileSync(r).toString('latin1').toLowerCase().includes(nombre));
  assert.deepEqual(conNombre, []);
});

console.log(`\n${bien} bien`);
