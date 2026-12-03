export type TipoEnvio = 'PARTICIPACION_14' | 'PARTICIPACION_18' | 'ESCRUTINIO';

export const ETIQUETA_TIPO: Record<TipoEnvio, string> = {
  PARTICIPACION_14: 'Participación 14:00',
  PARTICIPACION_18: 'Participación 18:00',
  ESCRUTINIO: 'Escrutinio',
};

export const TIPOS: TipoEnvio[] = ['PARTICIPACION_14', 'PARTICIPACION_18', 'ESCRUTINIO'];

export interface Mesa {
  codigo: string;
  concejo: string;
  circunscripcion: string;
  colegio: string;
  censo: number;
}

export interface Candidatura {
  siglas: string;
  nombre: string;
  orden: number;
}

export interface MisMesas {
  mesas: Mesa[];
  candidaturas: Candidatura[];
}

/** Datos que rellena el interventor (lo que viaja al servidor, sin los campos locales). */
export interface DatosEnvio {
  mesa: string;
  tipo: TipoEnvio;
  votantes: number;
  votosBlancos?: number;
  votosNulos?: number;
  votosCandidaturas?: Record<string, number>;
  observaciones?: string;
}

/** aceptado = el canal lo recibió pero el servidor aún no confirma que lo ha guardado (202). */
export type EstadoEnvio = 'pendiente' | 'aceptado' | 'enviado' | 'rechazado';

/** Envío tal como se guarda en el móvil. */
export interface Envio extends DatosEnvio {
  uuidCliente: string;
  creadoEnMovil: string;
  /** Número correlativo local: fija el orden de envío. */
  secuencia: number;
  estado: EstadoEnvio;
  /** Versión asignada por el servidor cuando está enviado. */
  version?: number;
  /** Motivos del rechazo. */
  errores?: string[];
  intentos: number;
  /** No reintentar antes de este instante (ms desde 1970), por la espera exponencial. */
  proximoIntento?: number;
  ultimoError?: string;
  enviadoEn?: string;
}

/** Resultado de intentar enviar por un canal, ya traducido a lo que le importa a la cola. */
export type RespuestaCanal =
  | { resultado: 'enviado'; version?: number }
  | { resultado: 'aceptado' }
  | { resultado: 'rechazado'; errores: string[] }
  | { resultado: 'sesion-caducada' }
  | { resultado: 'reintentar'; motivo: string };
