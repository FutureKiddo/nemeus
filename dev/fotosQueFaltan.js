// Las fotos de ejemplo de los ejercicios (assets/images/exercises/*.jpg) no van en el repositorio
// público: no son nuestras. Para que la app arranque igual sin ellas, metro.config.js pregunta aquí
// por cada imagen que se pide: si es una foto de ejercicio que no está en disco, Metro la cambia por
// dev/foto-que-falta.js (vale null), src/constants/exerciseImages.ts la quita de la lista y la app
// enseña su icono en lugar de la foto. Donde las fotos sí están, todo queda como siempre.
// Se prueba con scripts/test-fotos.mjs.
const fs = require('fs');
const path = require('path');

const SUSTITUTO = require.resolve('./foto-que-falta.js');
const ES_FOTO = /(^|[\\/])assets[\\/]images[\\/]exercises[\\/][^\\/]+\.(jpe?g|png|webp)$/i;

/**
 * La ruta del sustituto si `nombre` (pedido desde el archivo `origen`) es una foto de ejercicio que
 * no está; si no, null (Metro la resuelve como siempre). Solo rutas relativas o absolutas: un alias
 * como «@/…» no se puede comprobar aquí y se deja tal cual.
 */
function fotoQueFalta(origen, nombre, existe = fs.existsSync) {
  if (!ES_FOTO.test(nombre)) return null;
  if (!nombre.startsWith('.') && !path.isAbsolute(nombre)) return null;
  const ruta = path.isAbsolute(nombre) ? nombre : path.resolve(path.dirname(origen), nombre);
  return existe(ruta) ? null : SUSTITUTO;
}

module.exports = { fotoQueFalta, SUSTITUTO };
