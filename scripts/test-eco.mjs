// Tests for the pure modules (no React Native): src/utils/ecoCore.ts and src/utils/photoCompare.ts.
// They are transpiled with the project's own TypeScript and run in plain Node.
// Run: node scripts/test-eco.mjs
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const dir = mkdtempSync(join(tmpdir(), 'nemeus-test-'));
async function cargar(ruta) {
  const js = ts.transpileModule(readFileSync(ruta, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const f = join(dir, ruta.replace(/[\\/]/g, '_').replace(/\.ts$/, '.mjs'));
  writeFileSync(f, js);
  return import(pathToFileURL(f).href);
}

const eco = await cargar('src/utils/ecoCore.ts');
const fotos = await cargar('src/utils/photoCompare.ts');

let bien = 0;
function prueba(nombre, fn) {
  fn();
  bien++;
  console.log('  ok   ' + nombre);
}

console.log('ecoCore');
prueba('el código se limpia', () => {
  assert.equal(eco.limpiarCodigo(' abcd-2345 x'), 'ABCD2345');
});
prueba('la sesión vale con un minuto de margen', () => {
  assert.equal(eco.sesionValida(1_000_000, 1_000_000 - 120_000), true);
  assert.equal(eco.sesionValida(1_000_000, 1_000_000 - 30_000), false);
});
prueba('entrenos terminados de los últimos días → hábito hecho en Glaux', () => {
  const entrenos = [
    { date: '2026-12-23', status: 'completed', durationSeconds: 3900 },
    { date: '2026-12-22', status: 'in_progress' },
    { date: '2026-12-21', status: 'completed', durationSeconds: 3000 },
    { date: '2026-12-15', status: 'completed' }, // demasiado viejo
  ];
  const { eventos, fechas } = eco.eventosDeEntrenos(entrenos, [], '2026-12-23', false);
  assert.deepEqual(fechas, ['2026-12-21', '2026-12-23']);
  assert.equal(eventos.length, 2);
  assert.deepEqual(eventos[1], { para: 'glaux', tipo: 'habito.hecho', datos: { icono: 'gimnasio', buscar: 'gimnasio', fecha: '2026-12-23', hecho: true } });
});
prueba('con Ethia en casa también va a Ethia (tipo kosmia), con los minutos', () => {
  const { eventos } = eco.eventosDeEntrenos([{ date: '2026-12-23', status: 'completed', durationSeconds: 3900 }], [], '2026-12-23', true);
  assert.equal(eventos.length, 2);
  assert.equal(eventos[1].para, 'kosmia');
  assert.equal(eventos[1].datos.valor, 65);
});
prueba('lo ya enviado no se repite', () => {
  const { eventos } = eco.eventosDeEntrenos([{ date: '2026-12-23', status: 'completed' }], ['2026-12-23'], '2026-12-23', true);
  assert.equal(eventos.length, 0);
});
prueba('la cola guarda como mucho 50 y los enviados 30', () => {
  const cola = eco.encolar(Array.from({ length: 49 }, (_, i) => ({ para: 'glaux', tipo: 'x', datos: { i } })), [
    { para: 'glaux', tipo: 'x', datos: { i: 49 } },
    { para: 'glaux', tipo: 'x', datos: { i: 50 } },
  ]);
  assert.equal(cola.length, 50);
  assert.equal(cola[0].datos.i, 1);
  const env = eco.recordarEnviados(Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, '0')}`), ['2026-12-01']);
  assert.equal(env.length, 30);
  assert.equal(env.at(-1), '2026-12-01');
});
prueba('Ethia en la lista de aparatos (sigue con el tipo kosmia)', () => {
  assert.equal(eco.ECO_TIPO_ETHIA, 'kosmia');
  assert.equal(eco.hayEthiaEn([{ tipo: 'glaux' }, { tipo: 'kosmia' }]), true);
  assert.equal(eco.hayEthiaEn([{ tipo: 'nemeus' }]), false);
});
prueba('nombres nuevos: tipo nemeus y clave nemeus.estado, nunca los viejos', () => {
  assert.equal(eco.ECO_TIPO, 'nemeus');
  assert.equal(eco.CLAVE_ESTADO, 'nemeus.estado');
  const { eventos } = eco.eventosDeEntrenos([{ date: '2026-12-23', status: 'completed', durationSeconds: 3600 }], [], '2026-12-23', true);
  assert.deepEqual(eventos.map((e) => e.para), ['glaux', 'kosmia']);
  assert.ok(!JSON.stringify(eventos).includes('lucero'));
});
prueba('si el servidor aún lo tiene como gym, se cambia una vez; si ya es nemeus, no', () => {
  assert.equal(eco.hayQueCambiarTipo({ conectado: true, tipo: 'gym' }), true);
  assert.equal(eco.hayQueCambiarTipo({ conectado: true, tipo: 'nemeus' }), false);
  assert.equal(eco.hayQueCambiarTipo({ conectado: true }), false);
});
prueba('la cola guardada con nombres viejos se convierte al cargarla', () => {
  const vieja = [
    { para: 'lucero', tipo: 'habito.hecho', datos: { fecha: '2026-12-20' } },
    { para: 'kosmia', tipo: 'habito.hecho', datos: { fecha: '2026-12-20' } },
    { para: 'cristal', tipo: 'aviso', datos: {} },
    { para: 'marte', tipo: 'x', datos: {} }, // desconocido: fuera
    { para: 'glaux', tipo: 'x' }, // sin datos: fuera
    null,
  ];
  assert.deepEqual(eco.normalizarCola(vieja).map((e) => e.para), ['glaux', 'kosmia', 'elysium']);
  assert.deepEqual(eco.normalizarCola(null), []);
  assert.deepEqual(eco.normalizarCola({ no: 'lista' }), []);
});
prueba('mensajes de error del servidor', () => {
  assert.equal(eco.mensajeDeError(400, '{"message":"Tipo de aparato desconocido"}'), 'Tipo de aparato desconocido');
  assert.equal(eco.mensajeDeError(502, '<html>'), 'El servidor ha dicho que no (502).');
  assert.equal(eco.cabeceras('t').Authorization, 'Bearer t');
  assert.equal(eco.cabeceras().Authorization, undefined);
});

console.log('photoCompare');
const lista = [
  { id: 1, date: '2026-09-01', pose: 'frente' },
  { id: 2, date: '2026-11-20', pose: 'frente' },
  { id: 3, date: '2026-12-02', pose: 'lado' },
  { id: 4, date: '2026-12-15', pose: 'frente' },
  { id: 5, date: '2026-12-22', pose: 'frente' },
];
prueba('pareja con la primera, la anterior y hace un mes', () => {
  assert.equal(fotos.parejaPara(lista, 'frente', 'primera').antes.id, 1);
  assert.equal(fotos.parejaPara(lista, 'frente', 'anterior').antes.id, 4);
  assert.equal(fotos.parejaPara(lista, 'frente', 'mes').antes.id, 2); // 32 días antes
  assert.equal(fotos.parejaPara(lista, 'frente', 'mes').ahora.id, 5);
  assert.equal(fotos.parejaPara(lista, 'lado', 'primera'), null);
});
prueba('referencias que tienen sentido', () => {
  assert.deepEqual(fotos.referenciasDisponibles(lista, 'frente'), ['anterior', 'mes', 'primera']);
  assert.deepEqual(fotos.referenciasDisponibles(lista.slice(0, 2), 'frente'), ['anterior']);
  assert.deepEqual(fotos.referenciasDisponibles(lista, 'espalda'), []);
});
prueba('la transparencia da la vuelta', () => {
  assert.equal(fotos.siguienteOpacidad(0.35), 0.55);
  assert.equal(fotos.siguienteOpacidad(0.75), 0.35);
  assert.equal(fotos.siguienteOpacidad(0.1), 0.35);
});
prueba('diferencia de peso con pesajes cercanos', () => {
  const pesos = [
    { date: '2026-11-19', weight: 71.4 },
    { date: '2026-12-21', weight: 69.3 },
  ];
  assert.equal(fotos.diferenciaPeso('2026-11-20', '2026-12-22', pesos), '−2,1 kg');
  assert.equal(fotos.diferenciaPeso('2026-09-01', '2026-12-22', pesos), null); // nadie se pesó en septiembre
  assert.equal(fotos.diasEntre('2026-11-20', '2026-12-22'), 32);
});

console.log(`\n${bien} bien`);
