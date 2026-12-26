import { requireOptionalNativeModule } from 'expo';

// La mudanza de paquete, lado JS de PuenteModule.kt (la lógica pura está en src/utils/puenteCore.ts).
// Fuera de Android (vista previa web) o con un nativo antiguo no hay módulo: todo devuelve «no hay
// nada que mudar», y la app abre como siempre.

interface PuenteNative {
  info(): {
    paquete: string;
    version: string;
    esPuente: boolean;
    mudadoA: string | null;
    mudadoEn: number;
    hayBase: boolean;
    saltado: boolean;
  };
  entrenos(): number;
  instalada(paquete: string): boolean;
  deshacerMudado(): boolean;
  viejo(): { instalada: boolean; version: string | null; puente: boolean };
  recibir(): Promise<{ manifiesto: string; recibido: string }>;
  confirmar(): Promise<{ fotos: number }>;
  descartar(): Promise<boolean>;
  avisarMudado(): Promise<boolean>;
  marcarSaltado(): boolean;
  abrirApp(paquete: string): boolean;
  abrirFicha(paquete: string): boolean;
  abrirFichaVieja(): boolean;
  versionAndroid(): number;
}

const native = requireOptionalNativeModule<PuenteNative>('NemeusPuente');

export const hayPuenteNativo = native != null;

export function infoNativa(): ReturnType<PuenteNative['info']> | null {
  try {
    return native?.info() ?? null;
  } catch (err) {
    console.warn('NemeusPuente.info failed', err);
    return null;
  }
}

export function viejaNativa(): ReturnType<PuenteNative['viejo']> | null {
  try {
    return native?.viejo() ?? null;
  } catch (err) {
    console.warn('NemeusPuente.viejo failed', err);
    return null;
  }
}

function hace<T>(nombre: string, llamada: (n: PuenteNative) => Promise<T>): Promise<T> {
  if (!native) return Promise.reject(new Error(`Este móvil no tiene ${nombre}.`));
  return llamada(native);
}

export const recibirDeLaVieja = () => hace('el puente', (n) => n.recibir());
export const confirmarRecibido = () => hace('el puente', (n) => n.confirmar());
export const descartarRecibido = () => hace('el puente', (n) => n.descartar());
export const avisarMudado = () => hace('el puente', (n) => n.avisarMudado());

/** Entrenos en la base nueva. Solo antes de que la app abra su base (la puerta de la mudanza). */
export function entrenosGuardados(): number {
  try {
    return native?.entrenos() ?? 0;
  } catch {
    return 0;
  }
}

export function estaInstalada(paquete: string): boolean {
  try {
    return native?.instalada(paquete) ?? false;
  } catch {
    return false;
  }
}

export function deshacerMudado(): void {
  try {
    native?.deshacerMudado();
  } catch (err) {
    console.warn('NemeusPuente.deshacerMudado failed', err);
  }
}

export function marcarSaltado(): void {
  try {
    native?.marcarSaltado();
  } catch (err) {
    console.warn('NemeusPuente.marcarSaltado failed', err);
  }
}

export function abrirApp(paquete: string): boolean {
  try {
    return native?.abrirApp(paquete) ?? false;
  } catch {
    return false;
  }
}

/** La ficha de la app en Ajustes de Android (con «Desinstalar»). */
export function abrirFichaApp(paquete: string): boolean {
  try {
    return native?.abrirFicha(paquete) ?? false;
  } catch {
    return false;
  }
}

/** Abre los ajustes de la app anterior sin incluir su identificador en la app nueva. */
export function abrirFichaVieja(): boolean {
  try {
    return native?.abrirFichaVieja() ?? false;
  } catch {
    return false;
  }
}

export function versionAndroid(): number {
  try {
    return native?.versionAndroid() ?? 0;
  } catch {
    return 0;
  }
}
