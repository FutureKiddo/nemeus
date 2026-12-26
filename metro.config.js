// Metro config.
//
// En todas las plataformas: si falta una foto de ejemplo de un ejercicio (el repositorio público no
// las lleva), se cambia por null y la app enseña su icono en vez de no arrancar (dev/fotosQueFaltan.js).
//
// El resto solo cuenta para la vista previa en el navegador (`npx expo start --web`), con la que se
// miran las pantallas en el PC sin móvil: Android e iOS empaquetan igual que antes.
//  - expo-sqlite on web runs on WebAssembly + SharedArrayBuffer, which needs .wasm assets and
//    the two cross-origin isolation headers below.
//  - Notifee and expo-task-manager have no web implementation, so on web they resolve to inert
//    stubs (dev/web-stubs/) instead of crashing the whole bundle at import time.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { fotoQueFalta } = require('./dev/fotosQueFaltan');

const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');

const webStubs = {
  '@notifee/react-native': path.resolve(__dirname, 'dev/web-stubs/notifee.js'),
  'expo-task-manager': path.resolve(__dirname, 'dev/web-stubs/task-manager.js'),
};
const defaultResolve = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const sustituto = fotoQueFalta(context.originModulePath, moduleName);
  if (sustituto) {
    return { type: 'sourceFile', filePath: sustituto };
  }
  if (platform === 'web' && webStubs[moduleName]) {
    return { type: 'sourceFile', filePath: webStubs[moduleName] };
  }
  return (defaultResolve ?? context.resolveRequest)(context, moduleName, platform);
};

config.server.enhanceMiddleware = (middleware) => (req, res, next) => {
  res.setHeader('Cross-Origin-Embedder-Policy', 'credentialless');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  middleware(req, res, next);
};

module.exports = config;
