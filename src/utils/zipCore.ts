// A small ZIP writer and reader, pure TypeScript, for «Exportar todo» (datos + fotos en un archivo).
// Only the "stored" method (no compression): the photos are JPEG and don't shrink anyway, and it
// keeps this short enough to test in full with node. The reader accepts only stored entries, which
// is what this app writes; a file re-zipped by another tool with compression is refused with a
// clear message instead of being half read. No ZIP64: one file stays far below 4 GB.

const FIRMA_LOCAL = 0x04034b50;
const FIRMA_CENTRAL = 0x02014b50;
const FIRMA_FINAL = 0x06054b50;
const UTF8 = 1 << 11;

let tablaCrc: Uint32Array | null = null;

function tabla(): Uint32Array {
  if (tablaCrc) return tablaCrc;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  tablaCrc = t;
  return t;
}

/** CRC-32 as ZIP uses it. Pass the previous value to continue over several pieces. */
export function crc32(datos: Uint8Array, anterior = 0): number {
  const t = tabla();
  let c = (anterior ^ 0xffffffff) >>> 0;
  for (let i = 0; i < datos.length; i++) c = t[(c ^ datos[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function utf8(texto: string): Uint8Array {
  return new TextEncoder().encode(texto);
}

function fechaDos(fecha: Date): { hora: number; dia: number } {
  const año = Math.max(1980, fecha.getFullYear());
  return {
    hora: (fecha.getHours() << 11) | (fecha.getMinutes() << 5) | Math.floor(fecha.getSeconds() / 2),
    dia: ((año - 1980) << 9) | ((fecha.getMonth() + 1) << 5) | fecha.getDate(),
  };
}

interface EntradaEscrita {
  nombre: Uint8Array;
  crc: number;
  tamaño: number;
  inicio: number;
}

/**
 * Writes a ZIP piece by piece, so the caller can send each piece to a file as it goes and never
 * holds every photo in memory at once: añadir() gives the bytes for one entry, cerrar() the index.
 */
export class EscritorZip {
  private entradas: EntradaEscrita[] = [];
  private escrito = 0;
  private readonly fecha: { hora: number; dia: number };

  constructor(fecha: Date = new Date()) {
    this.fecha = fechaDos(fecha);
  }

  /** Bytes for one stored entry: its local header followed by the data itself. */
  añadir(nombreArchivo: string, datos: Uint8Array): Uint8Array[] {
    const nombre = utf8(nombreArchivo);
    const crc = crc32(datos);
    const cabecera = new Uint8Array(30 + nombre.length);
    const v = new DataView(cabecera.buffer);
    v.setUint32(0, FIRMA_LOCAL, true);
    v.setUint16(4, 20, true);
    v.setUint16(6, UTF8, true);
    v.setUint16(8, 0, true);
    v.setUint16(10, this.fecha.hora, true);
    v.setUint16(12, this.fecha.dia, true);
    v.setUint32(14, crc, true);
    v.setUint32(18, datos.length, true);
    v.setUint32(22, datos.length, true);
    v.setUint16(26, nombre.length, true);
    v.setUint16(28, 0, true);
    cabecera.set(nombre, 30);
    this.entradas.push({ nombre, crc, tamaño: datos.length, inicio: this.escrito });
    this.escrito += cabecera.length + datos.length;
    return [cabecera, datos];
  }

  /** The central directory and its end record; nothing can be added after this. */
  cerrar(): Uint8Array {
    const largo = this.entradas.reduce((s, e) => s + 46 + e.nombre.length, 0);
    const salida = new Uint8Array(largo + 22);
    const v = new DataView(salida.buffer);
    let p = 0;
    for (const e of this.entradas) {
      v.setUint32(p, FIRMA_CENTRAL, true);
      v.setUint16(p + 4, 20, true);
      v.setUint16(p + 6, 20, true);
      v.setUint16(p + 8, UTF8, true);
      v.setUint16(p + 10, 0, true);
      v.setUint16(p + 12, this.fecha.hora, true);
      v.setUint16(p + 14, this.fecha.dia, true);
      v.setUint32(p + 16, e.crc, true);
      v.setUint32(p + 20, e.tamaño, true);
      v.setUint32(p + 24, e.tamaño, true);
      v.setUint16(p + 28, e.nombre.length, true);
      v.setUint32(p + 42, e.inicio, true);
      salida.set(e.nombre, p + 46);
      p += 46 + e.nombre.length;
    }
    v.setUint32(p, FIRMA_FINAL, true);
    v.setUint16(p + 8, this.entradas.length, true);
    v.setUint16(p + 10, this.entradas.length, true);
    v.setUint32(p + 12, largo, true);
    v.setUint32(p + 16, this.escrito, true);
    return salida;
  }
}

export interface EntradaZip {
  nombre: string;
  /** Where the data starts in the file (after the local header). */
  inicio: number;
  tamaño: number;
  crc: number;
}

/** Reads `largo` bytes at `desde`, from a file handle or from memory. */
export type Lector = (desde: number, largo: number) => Uint8Array;

export class ZipNoValido extends Error {}

/** Lists the entries of a ZIP this app wrote. Throws ZipNoValido if it isn't one it can read. */
export function leerIndiceZip(tamañoTotal: number, leer: Lector): EntradaZip[] {
  if (tamañoTotal < 22) throw new ZipNoValido('El archivo está vacío o cortado.');
  // The end record is the last 22 bytes, unless a comment follows it (up to 64 KB).
  const cola = Math.min(tamañoTotal, 22 + 0xffff);
  const fin = leer(tamañoTotal - cola, cola);
  let pos = -1;
  for (let i = fin.length - 22; i >= 0; i--) {
    if (fin[i] === 0x50 && fin[i + 1] === 0x4b && fin[i + 2] === 0x05 && fin[i + 3] === 0x06) {
      pos = i;
      break;
    }
  }
  if (pos < 0) throw new ZipNoValido('No es un .zip o está cortado.');
  const vf = new DataView(fin.buffer, fin.byteOffset, fin.byteLength);
  const cuantas = vf.getUint16(pos + 10, true);
  const largoCentral = vf.getUint32(pos + 12, true);
  const inicioCentral = vf.getUint32(pos + 16, true);
  if (inicioCentral + largoCentral > tamañoTotal) throw new ZipNoValido('El .zip está cortado.');

  const central = leer(inicioCentral, largoCentral);
  const vc = new DataView(central.buffer, central.byteOffset, central.byteLength);
  const lector = new TextDecoder();
  const entradas: EntradaZip[] = [];
  let p = 0;
  for (let n = 0; n < cuantas; n++) {
    if (p + 46 > central.length || vc.getUint32(p, true) !== FIRMA_CENTRAL) throw new ZipNoValido('El índice del .zip está dañado.');
    const metodo = vc.getUint16(p + 10, true);
    const crc = vc.getUint32(p + 16, true);
    const comprimido = vc.getUint32(p + 20, true);
    const tamaño = vc.getUint32(p + 24, true);
    const largoNombre = vc.getUint16(p + 28, true);
    const largoExtra = vc.getUint16(p + 30, true);
    const largoComentario = vc.getUint16(p + 32, true);
    const local = vc.getUint32(p + 42, true);
    const nombre = lector.decode(central.subarray(p + 46, p + 46 + largoNombre));
    p += 46 + largoNombre + largoExtra + largoComentario;
    if (nombre.endsWith('/')) continue; // a folder entry, nothing to read
    if (metodo !== 0 || comprimido !== tamaño) {
      throw new ZipNoValido('Este .zip está comprimido con otra app. Usa el archivo tal cual lo hizo Nemeus.');
    }
    const cabecera = leer(local, 30);
    if (cabecera.length < 30) throw new ZipNoValido('El .zip está cortado.');
    const vl = new DataView(cabecera.buffer, cabecera.byteOffset, cabecera.byteLength);
    if (vl.getUint32(0, true) !== FIRMA_LOCAL) throw new ZipNoValido('El .zip está dañado.');
    const inicio = local + 30 + vl.getUint16(26, true) + vl.getUint16(28, true);
    if (inicio + tamaño > tamañoTotal) throw new ZipNoValido('El .zip está cortado.');
    entradas.push({ nombre, inicio, tamaño, crc });
  }
  return entradas;
}

/** A Lector over bytes already in memory (tests, small files). */
export function lectorDeMemoria(bytes: Uint8Array): Lector {
  return (desde, largo) => bytes.subarray(desde, Math.min(bytes.length, desde + largo));
}

/** Joins pieces into one array (tests, small files). */
export function unir(trozos: Uint8Array[]): Uint8Array {
  const total = trozos.reduce((s, t) => s + t.length, 0);
  const salida = new Uint8Array(total);
  let p = 0;
  for (const t of trozos) {
    salida.set(t, p);
    p += t.length;
  }
  return salida;
}

/** True when the first bytes are a ZIP's ("PK\x03\x04"), to tell a .zip from a .db when restoring. */
export function pareceZip(primeros: Uint8Array): boolean {
  return primeros.length >= 4 && primeros[0] === 0x50 && primeros[1] === 0x4b && primeros[2] === 0x03 && primeros[3] === 0x04;
}
