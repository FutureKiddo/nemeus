# Nemeus

Página: https://futurekiddo.github.io/nemeus/

<p>
  <img src="docs/media/01-inicio.webp" width="24%" alt="Inicio: la rutina de hoy, la semana y los accesos">
  <img src="docs/media/03-entreno-en-marcha.webp" width="24%" alt="Entreno en marcha: el ejercicio, la serie y el descanso">
  <img src="docs/media/04-calendario.webp" width="24%" alt="Calendario con los días entrenados">
  <img src="docs/media/05-progreso.webp" width="24%" alt="Progreso: semanas seguidas, kilos y récords">
</p>

Nemeus es la app del gimnasio de la familia Elysium. Te dice qué toca hoy, te lleva serie a serie con el descanso contado y guarda tu progreso: pesos, récords, racha, peso corporal y fotos.

Todo se guarda en el móvil, en una base SQLite local. No necesita cuenta ni internet.

Funciona en Android 7.0 o más nuevo (arm64).

## Qué tiene

- **Inicio:** la rutina de hoy, la semana y los accesos a Historial, Progreso, Cuerpo y Mi rutina.
- **Entreno en marcha:** el ejercicio actual en grande, las series, el descanso con aviso y lo que viene después.
- **Mi rutina:** días, ejercicios, series, repeticiones y descanso, todo editable.
- **Calendario e historial:** qué entrenaste cada día y cuánto tardaste.
- **Progreso:** semanas seguidas, kilos movidos, récords, mapa de actividad y recuperación por músculo.
- **Cuerpo:** peso, objetivo y fotos de progreso con comparación «Fantasma».
- **Widget** «Entrenamiento de hoy», modo No molestar mientras entrenas y copia automática semanal.
- **Conexiones:**
  - con Elysium en el PC, por la Wi-Fi de casa: calendario, racha y widget;
  - con Tu casa, el ecosistema común: marca «Ir al gym» en Glaux y en Ethia.
- **Diseños:** Nemeus (por defecto), Suizo, Expresivo, Neón, Bento y Revista, en claro u oscuro.

## Privacidad

- Sin cuenta, sin anuncios y sin analíticas.
- Tus entrenos, tus fotos y tus ajustes se quedan en el móvil. Las copias que exportas van donde tú elijas.
- Solo sale algo si conectas Nemeus:
  - con Elysium en el PC, el resumen de tus entrenos va a tu PC por la Wi-Fi de casa;
  - con Tu casa, el aviso de «Ir al gym» y ese resumen pasan por el servidor de la casa, y solo los pueden leer los aparatos de tu casa.

## Desarrollo

Es un proyecto Expo SDK 57 con React Native 0.86, expo-router y expo-sqlite.

```bash
npm install
npx expo start --web   # vista previa en el PC con datos de demo
npx tsc --noEmit       # comprobar tipos
node scripts/test-eco.mjs      # y test-puente, test-zip, test-elysium y test-fotos
```

El APK de Android se compila en local con Gradle (`android/`), solo para arm64. Se firma con la misma clave que la app instalada, así la actualización conserva tus datos.

## Descargar

- **APK:** en [la última versión](https://github.com/FutureKiddo/nemeus/releases/latest).
- **Tienda de Elysium:** en Elysium para Android o en Ágora, en el PC, busca Nemeus y pulsa Instalar.

## Licencia

Código abierto bajo la [GPL-3.0](LICENSE). La plantilla de Expo de la que salió el proyecto tiene su propia licencia MIT, en [LICENCIA-PLANTILLA-EXPO.txt](LICENCIA-PLANTILLA-EXPO.txt). Es parte de la familia Elysium: [Elysium](https://futurekiddo.github.io/elysium/), [Elysium para Android](https://futurekiddo.github.io/elysium-movil/), [Apolus](https://futurekiddo.github.io/apolus/), [Glaux](https://futurekiddo.github.io/glaux/), [Ethia](https://futurekiddo.github.io/ethia/), [Nemeus](https://futurekiddo.github.io/nemeus/), [Argeus](https://futurekiddo.github.io/argeus/) y [Graphis](https://futurekiddo.github.io/graphis/).

Las imágenes griegas de la página web (carpeta `docs/`) son de Wikimedia Commons y del Metropolitan Museum of Art; su autor y su licencia salen al pie de la página.

Las fotos de los ejercicios no están en el repositorio; sin ellas, la app enseña el icono de cada ejercicio.
