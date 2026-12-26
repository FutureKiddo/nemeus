// Tests de las fotos de ejemplo de los ejercicios que faltan (el repositorio público no las lleva):
// que Metro cambia cada foto que no está por null, que la app la quita de su lista y que sin foto se ve
// el icono. Simula que faltan sin tocar las de verdad. Run (desde la raíz): node scripts/test-fotos.mjs
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const raiz = process.cwd();
const { fotoQueFalta, SUSTITUTO } = require(join(raiz, 'dev/fotosQueFaltan.js'));
const ORIGEN = join(raiz, 'src/constants/exerciseImages.ts');
const fuente = readFileSync(ORIGEN, 'utf8');
const pedidas = [...fuente.matchAll(/require\('([^']+)'\)/g)].map((m) => m[1]);
const leer = (ruta) => readFileSync(ruta, 'utf8');

/** Evalúa exerciseImages.ts con un require que hace de Metro. */
function cargarLista(requireFalso) {
  const js = ts.transpileModule(fuente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const modulo = { exports: {} };
  new Function('require', 'module', 'exports', js)(requireFalso, modulo, modulo.exports);
  return modulo.exports.EXERCISE_IMAGES;
}

let bien = 0;
function prueba(nombre, fn) {
  fn();
  bien++;
  console.log('  ok   ' + nombre);
}

console.log('Metro y las fotos que faltan');
prueba('todas las fotos se piden con ruta relativa a assets/images/exercises', () => {
  assert.ok(pedidas.length >= 29, `solo ${pedidas.length} fotos`);
  for (const p of pedidas) assert.match(p, /^\.\.\/\.\.\/assets\/images\/exercises\/[a-z0-9_]+\.jpg$/, p);
});
prueba('si no está, se cambia por el sustituto; si está, se deja (simulado)', () => {
  for (const p of pedidas) {
    assert.equal(fotoQueFalta(ORIGEN, p, () => false), SUSTITUTO, p);
    assert.equal(fotoQueFalta(ORIGEN, p, () => true), null, p);
  }
});
prueba('mira la ruta de verdad, relativa al archivo que la pide', () => {
  const vistas = [];
  fotoQueFalta(ORIGEN, '../../assets/images/exercises/press_pecho.jpg', (r) => (vistas.push(r), true));
  assert.deepEqual(vistas, [resolve(dirname(ORIGEN), '../../assets/images/exercises/press_pecho.jpg')]);
  // En esta copia: sustituto justo para las que no están en disco.
  for (const p of pedidas) {
    const esta = existsSync(resolve(dirname(ORIGEN), p));
    assert.equal(fotoQueFalta(ORIGEN, p), esta ? null : SUSTITUTO, p);
  }
});
prueba('lo que no es una foto de ejercicio no se toca', () => {
  const nunca = () => false;
  for (const nombre of ['react-native', 'expo-image', '../../assets/images/icon.png', './assets/sounds/fin.wav', '@/assets/images/exercises/remo.jpg', 'assets/images/exercises/remo.jpg'])
    assert.equal(fotoQueFalta(ORIGEN, nombre, nunca), null, nombre);
});
prueba('el sustituto vale null', () => {
  assert.equal(require(SUSTITUTO), null);
});
prueba('metro.config.js lo hace antes que nada, en Android, iOS y web', () => {
  const config = require(join(raiz, 'metro.config.js'));
  const contexto = {
    originModulePath: ORIGEN,
    resolveRequest: () => assert.fail('una foto que falta no debe llegar al resolvedor normal'),
  };
  for (const plataforma of ['android', 'ios', 'web'])
    assert.deepEqual(
      config.resolver.resolveRequest(contexto, '../../assets/images/exercises/no_existe_nunca.jpg', plataforma),
      { type: 'sourceFile', filePath: SUSTITUTO },
      plataforma
    );
});

console.log('la app sin fotos');
prueba('sin ninguna foto la lista queda vacía; con todas, completa', () => {
  assert.deepEqual(cargarLista(() => null), {});
  let n = 0;
  const todas = cargarLista(() => ++n);
  assert.equal(Object.keys(todas).length, pedidas.length);
  assert.ok(Object.values(todas).every((v) => typeof v === 'number'));
});
prueba('si falta una, solo esa sale de la lista', () => {
  const lista = cargarLista((p) => (p.endsWith('/hip_thrust.jpg') ? null : 7));
  assert.equal(lista.hip_thrust, undefined);
  assert.equal(lista.press_pecho, 7);
  assert.equal(Object.keys(lista).length, pedidas.length - 1);
});
prueba('sin foto: la tarjeta enseña el icono de la pesa y las pantallas no ponen foto', () => {
  const tarjeta = leer('src/components/WorkoutExerciseCard.tsx');
  assert.match(tarjeta, /const image = EXERCISE_IMAGES\[exercise\.key\];/);
  assert.match(tarjeta, /\{image \? \(\s*<Image source=\{image\}[\s\S]*?\) : \(\s*<View[^>]*>\s*<Ionicons name="barbell"/);
  assert.match(leer('src/app/exercise/[key].tsx'), /\{EXERCISE_IMAGES\[exercise\.key\] && \(\s*<Image/);
  assert.match(leer('src/app/workout/[date]/exercise/[routineExerciseId].tsx'), /\{EXERCISE_IMAGES\[exercise\.key\] && phase === 'ready' && \(\s*<Image/);
});

console.log(`\n${bien} bien`);
