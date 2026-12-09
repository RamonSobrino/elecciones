import { TipoEnvio } from '../dominio/modelos';

/** Máximo de fotos por (mesa, tipo, usuario): un acta puede tener varias hojas. */
export const LIMITE_FOTOS = 6;
/** Máximo de fotos de «otros documentos» por (mesa, usuario). */
export const LIMITE_OTROS = 10;

/** Qué documenta una foto: un acta de escrutinio, la de constitución, una incidencia u otro documento. */
export type TipoFoto = TipoEnvio | 'CONSTITUCION' | 'INCIDENCIA' | 'OTRO';

/** Límite de fotos para un tipo (con INCIDENCIA se cuenta por incidencia). */
export const limiteFotos = (tipo: TipoFoto): number => (tipo === 'OTRO' ? LIMITE_OTROS : LIMITE_FOTOS);
/** Lado mayor tras comprimir, en píxeles. */
export const LADO_MAXIMO_PX = 2000;
/** Lo máximo que acepta el servidor por foto. */
export const TAMANO_MAXIMO_BYTES = 8 * 1024 * 1024;

export type EstadoFoto = 'pendiente' | 'subida' | 'error';

/** Foto de un acta tal como se guarda en el móvil (IndexedDB): el blob ya comprimido y sus metadatos. */
export interface FotoActa {
  uuidCliente: string;
  mesa: string;
  tipo: TipoFoto;
  /** uuid de la incidencia a la que pertenece (solo tipo INCIDENCIA). */
  incidencia?: string;
  /** Descripción (solo tipo OTRO). */
  descripcion?: string;
  /** Quien la hizo (nombre de la sesión): cada persona ve y cuenta solo las suyas. */
  usuario: string;
  blob: Blob;
  bytes: number;
  ancho: number;
  alto: number;
  creadaEnMovil: string;
  /** Número correlativo local: fija el orden de subida. */
  secuencia: number;
  estado: EstadoFoto;
  intentos: number;
  /** No reintentar antes de este instante (ms desde 1970). */
  proximoIntento?: number;
  /** Motivo del último fallo temporal. */
  ultimoError?: string;
  /** Motivos del error definitivo, tal como los da el servidor. */
  errores?: string[];
  subidaEn?: string;
}

/** Resultado de subir una foto, ya traducido a lo que le importa a la cola. */
export type RespuestaFoto =
  | { resultado: 'subida' }
  | { resultado: 'rechazada'; errores: string[]; estado?: number }
  | { resultado: 'sesion-caducada' }
  | { resultado: 'reintentar'; motivo: string };

/** Fotos que cuentan para el límite: lo ya subido (según el servidor o según este móvil, lo mayor) más lo pendiente. */
export function fotosContadas(enServidor: number, locales: Pick<FotoActa, 'estado'>[]): number {
  const subidasLocales = locales.filter((f) => f.estado === 'subida').length;
  const pendientes = locales.filter((f) => f.estado === 'pendiente').length;
  return Math.max(enServidor, subidasLocales) + pendientes;
}
