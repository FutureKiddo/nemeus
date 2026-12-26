// Tests de «Exportar todo»: el ZIP hecho a mano (src/utils/zipCore.ts) y la revisión del .zip antes
// de restaurar (src/utils/exportarTodoCore.ts). Además del ida y vuelta en memoria, el .zip que
// escribimos lo abre el zipfile de Python (un lector estándar), y un .zip de Python lo leemos
// nosotros. Se transpila con el TypeScript del proyecto y corre en Node. Run: node scripts/test-zip.mjs
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const dir = mkdtempSync(join(tmpdir(), 'nemeus-zip-'));
async function cargar(ruta) {
  const js = ts.transpileModule(readFileSync(ruta, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const f = join(dir, ruta.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs'));
  writeFileSync(f, js);
  return import(pathToFileURL(f).href);
}
const leer = (ruta) => readFileSync(ruta, 'utf8');

const z = await cargar('src/utils/zipCore.ts');
const t = await cargar('src/utils/exportarTodoCore.ts');

let bien = 0;
function prueba(nombre, fn) {
  fn();
  bien++;
  console.log('  ok   ' + nombre);
}

const texto = (s) => new TextEncoder().encode(s);
function aleatorio(n, semilla) {
  const b = new Uint8Array(n);
  let x = semilla;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    b[i] = x >>> 24;
  }
  return b;
}

/** Writes a zip the way exportarTodo.ts does: entries one by one, then the index. */
function hacerZip(entradas) {
  const e = new z.EscritorZip(new Date(2026, 11, 26, 10, 30, 14));
  const trozos = [];
  for (const [nombre, datos] of entradas) trozos.push(...e.añadir(nombre, datos));
  trozos.push(e.cerrar());
  return z.unir(trozos);
}

const base = aleatorio(150_000, 7);
const foto1 = aleatorio(48_321, 11);
const foto2 = aleatorio(9, 13);
const manifiesto = (fotos, extra = {}) =>
  texto(JSON.stringify(t.crearManifiesto({ version: '2.0.0', creado: '2026-12-26T10:30:14Z', entrenos: 212, fotos, ...extra })));
const fotosBien = [
  { nombre: 'foto_1766000000000.jpg', bytes: foto1.length },
  { nombre: 'foto_1766000000001.jpg', bytes: foto2.length },
];
const zipBueno = hacerZip([
  [t.ZIP_DATOS, base],
  [t.ZIP_FOTOS + 'foto_1766000000000.jpg', foto1],
  [t.ZIP_FOTOS + 'foto_1766000000001.jpg', foto2],
  [t.ZIP_MANIFIESTO, manifiesto(fotosBien)],
]);

console.log('el ZIP');
prueba('CRC-32 como el de siempre (y por trozos da lo mismo)', () => {
  assert.equal(z.crc32(texto('123456789')), 0xcbf43926);
  assert.equal(z.crc32(new Uint8Array(0)), 0);
  assert.equal(z.crc32(base.subarray(1000), z.crc32(base.subarray(0, 1000))), z.crc32(base));
});
prueba('lo escrito se lee igual: nombres, tamaños y bytes', () => {
  const entradas = z.leerIndiceZip(zipBueno.length, z.lectorDeMemoria(zipBueno));
  assert.deepEqual(entradas.map((e) => [e.nombre, e.tamaño]), [
    ['nemeus.db', base.length],
    ['progreso/foto_1766000000000.jpg', foto1.length],
    ['progreso/foto_1766000000001.jpg', foto2.length],
    ['nemeus.json', manifiesto(fotosBien).length],
  ]);
  const datos = zipBueno.subarray(entradas[0].inicio, entradas[0].inicio + entradas[0].tamaño);
  assert.deepEqual(datos, base);
  assert.equal(z.crc32(datos), entradas[0].crc);
  assert.ok(z.pareceZip(zipBueno.subarray(0, 4)));
  assert.ok(!z.pareceZip(texto('SQLite format 3\0')));
});
prueba('un lector estándar (zipfile de Python) lo abre y comprueba sus CRC', () => {
  const ruta = join(dir, 'nemeus_todo.zip');
  writeFileSync(ruta, zipBueno);
  const salida = execFileSync(
    'python',
    ['-I', '-c', 'import sys,zipfile,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps([z.testzip(),[(i.filename,i.file_size,i.date_time) for i in z.infolist()]]))', ruta],
    { encoding: 'utf8' }
  );
  const [roto, lista] = JSON.parse(salida);
  assert.equal(roto, null);
  assert.equal(lista.length, 4);
  assert.deepEqual(lista[0], ['nemeus.db', base.length, [2026, 12, 26, 10, 30, 14]]);
});
prueba('un .zip sin comprimir de otra herramienta se lee; uno comprimido se rechaza con un motivo claro', () => {
  const guardado = join(dir, 'python_stored.zip');
  const comprimido = join(dir, 'python_deflated.zip');
  execFileSync('python', [
    '-I', '-c',
    "import sys,zipfile\nfor ruta,modo in ((sys.argv[1],zipfile.ZIP_STORED),(sys.argv[2],zipfile.ZIP_DEFLATED)):\n  with zipfile.ZipFile(ruta,'w',modo) as z:\n    z.writestr('progreso/',b'')\n    z.writestr('nemeus.db',b'hola '*400)\n  z=zipfile.ZipFile(ruta,'a');z.comment=b'comentario';z.close()",
    guardado, comprimido,
  ]);
  const b = readFileSync(guardado);
  const entradas = z.leerIndiceZip(b.length, z.lectorDeMemoria(new Uint8Array(b)));
  assert.deepEqual(entradas.map((e) => e.nombre), ['nemeus.db']); // la carpeta se salta
  assert.equal(new TextDecoder().decode(b.subarray(entradas[0].inicio, entradas[0].inicio + 10)), 'hola hola ');
  const c = new Uint8Array(readFileSync(comprimido));
  assert.throws(() => z.leerIndiceZip(c.length, z.lectorDeMemoria(c)), (e) => e instanceof z.ZipNoValido && /comprimido/.test(e.message));
});
prueba('cortado, vacío o que no es un zip: ZipNoValido, nunca un fallo raro', () => {
  for (const malo of [new Uint8Array(0), zipBueno.subarray(0, 21), zipBueno.subarray(0, zipBueno.length - 30), texto('SQLite format 3\0'.repeat(10))]) {
    assert.throws(() => z.leerIndiceZip(malo.length, z.lectorDeMemoria(malo)), (e) => e instanceof z.ZipNoValido, String(malo.length));
  }
  const final = zipBueno.subarray(zipBueno.length - 22);
  const soloIndice = new Uint8Array(zipBueno.length);
  soloIndice.set(final, zipBueno.length - 22);
  assert.throws(() => z.leerIndiceZip(soloIndice.length, z.lectorDeMemoria(soloIndice)), (e) => e instanceof z.ZipNoValido);
});

console.log('revisar el .zip antes de restaurar');
const revisar = (zip) => {
  const entradas = z.leerIndiceZip(zip.length, z.lectorDeMemoria(zip));
  const m = entradas.find((e) => e.nombre === t.ZIP_MANIFIESTO);
  return t.revisarZip(entradas, m ? new TextDecoder().decode(zip.subarray(m.inicio, m.inicio + m.tamaño)) : null);
};
prueba('un «Exportar todo» bueno da la base y sus fotos', () => {
  const r = revisar(zipBueno);
  assert.ok(!('error' in r));
  assert.equal(r.datos.nombre, 'nemeus.db');
  assert.deepEqual(r.fotos.map((f) => f.nombre), ['foto_1766000000000.jpg', 'foto_1766000000001.jpg']);
  assert.equal(r.manifiesto.entrenos, 212);
});
prueba('si falta una foto (o pesa otra cosa) no se restaura a medias', () => {
  const sinUna = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_FOTOS + 'foto_1766000000000.jpg', foto1], [t.ZIP_MANIFIESTO, manifiesto(fotosBien)]]);
  assert.deepEqual(revisar(sinUna), { error: 'Falta una foto de progreso en el .zip. Vuelve a exportarlo.' });
  const sinFotos = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_MANIFIESTO, manifiesto(fotosBien)]]);
  assert.match(revisar(sinFotos).error, /^Faltan 2 fotos/);
  const otraTalla = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_FOTOS + 'foto_1766000000000.jpg', foto2], [t.ZIP_FOTOS + 'foto_1766000000001.jpg', foto2], [t.ZIP_MANIFIESTO, manifiesto(fotosBien)]]);
  assert.match(revisar(otraTalla).error, /^Falta una foto/);
});
prueba('un .zip que no es nuestro, o de una Nemeus más nueva, se explica', () => {
  const ajeno = hacerZip([['fotos/playa.jpg', foto1]]);
  assert.deepEqual(revisar(ajeno), { error: 'Ese .zip no es un «Exportar todo» de Nemeus.' });
  const sinManifiesto = hacerZip([[t.ZIP_DATOS, base]]);
  assert.match(revisar(sinManifiesto).error, /no es un «Exportar todo»/);
  const deOtraApp = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_MANIFIESTO, texto('{"app":"glaux","fotos":[]}')]]);
  assert.match(revisar(deOtraApp).error, /no es un «Exportar todo»/);
  const roto = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_MANIFIESTO, texto('{ esto no')]]);
  assert.match(revisar(roto).error, /no es un «Exportar todo»/);
  const nueva = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_MANIFIESTO, manifiesto([], { formato: 2 })]]);
  assert.match(revisar(nueva).error, /Nemeus más nueva/);
});
prueba('una entrada con un nombre raro nunca sale de la carpeta de fotos', () => {
  for (const malo of ['progreso/../nemeus.db', 'progreso/.oculta', 'progreso/sub/foto.jpg', 'progreso/', 'progreso/a b.jpg', '../progreso/x.jpg', 'progreso/' + 'a'.repeat(121)]) {
    assert.equal(t.fotoDeEntrada(malo), null, malo);
  }
  assert.equal(t.fotoDeEntrada('progreso/foto_1766000000000.jpg'), 'foto_1766000000000.jpg');
  const conTrampa = hacerZip([[t.ZIP_DATOS, base], [t.ZIP_FOTOS + '../nemeus.db', foto2], [t.ZIP_MANIFIESTO, manifiesto([])]]);
  assert.deepEqual(revisar(conTrampa).fotos, []);
});

console.log('la app usa todo esto');
prueba('exportar escribe base, fotos y manifiesto; restaurar comprueba el CRC y acepta .db y .zip', () => {
  const exportar = leer('src/utils/exportarTodo.ts');
  for (const trozo of ['ZIP_DATOS', 'ZIP_FOTOS + nombre', 'ZIP_MANIFIESTO', 'escritor.cerrar()', 'nombreFotoValido(nombre)', "mimeType: 'application/zip'"]) assert.ok(exportar.includes(trozo), trozo);
  const restaurar = leer('src/utils/restoreBackup.ts');
  for (const trozo of ['pareceZip(', 'crc32(bytes) !== entrada.crc', 'revisarZip(', 'photoUri(nombre)', 'photos: fotos.length']) assert.ok(restaurar.includes(trozo), trozo);
  const ajustes = leer('src/app/ajustes.tsx');
  assert.ok(ajustes.includes("run('todo', () => exportarTodo(db))"));
  assert.ok(ajustes.includes('await applyPickedBackup(db)'));
});

console.log(`\n${bien} bien`);
