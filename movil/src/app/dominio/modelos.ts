export type TipoEnvio = 'PARTICIPACION_12' | 'PARTICIPACION_14' | 'PARTICIPACION_16' | 'PARTICIPACION_18' | 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL';

export const ETIQUETA_TIPO: Record<TipoEnvio, string> = {
  PARTICIPACION_12: 'Participación 12:00',
  PARTICIPACION_14: 'Participación 14:00',
  PARTICIPACION_16: 'Participación 16:00',
  PARTICIPACION_18: 'Participación 18:00',
  ESCRUTINIO: 'Escrutinio autonómico',
  ESCRUTINIO_MUNICIPAL: 'Escrutinio municipal',
};

/** Orden de envío a lo largo del día. */
export const TIPOS: TipoEnvio[] = ['PARTICIPACION_12', 'PARTICIPACION_14', 'PARTICIPACION_16', 'PARTICIPACION_18', 'ESCRUTINIO', 'ESCRUTINIO_MUNICIPAL'];

export const esEscrutinio = (tipo: TipoEnvio): boolean => tipo === 'ESCRUTINIO' || tipo === 'ESCRUTINIO_MUNICIPAL';

export const TIPOS_PARTICIPACION: TipoEnvio[] = TIPOS.filter((t) => !esEscrutinio(t));

/** Horas de participación (las que van en la ruta). */
export const HORAS_PARTICIPACION = [12, 14, 16, 18] as const;

export const tipoDeHora = (hora: number): TipoEnvio | undefined =>
  HORAS_PARTICIPACION.includes(hora as 12 | 14 | 16 | 18) ? (`PARTICIPACION_${hora}` as TipoEnvio) : undefined;

export const horaDeTipo = (tipo: TipoEnvio): number | undefined => (esEscrutinio(tipo) ? undefined : Number(tipo.slice(-2)));

/**
 * Hora de participación que toca enviar: la última aún sin enviar cuya hora ya ha llegado;
 * si todavía no ha llegado ninguna, la primera sin enviar; si están todas enviadas, la última.
 */
export function horaSugerida(ahora: Date, enviadas: TipoEnvio[]): number {
  const pendientes = HORAS_PARTICIPACION.filter((h) => !enviadas.includes(`PARTICIPACION_${h}` as TipoEnvio));
  if (pendientes.length === 0) return HORAS_PARTICIPACION[HORAS_PARTICIPACION.length - 1];
  const llegadas = pendientes.filter((h) => h <= ahora.getHours());
  return llegadas.length ? llegadas[llegadas.length - 1] : pendientes[0];
}

export interface Mesa {
  codigo: string;
  concejo: string;
  circunscripcion: string;
  /** Nombre del local electoral. */
  colegio: string;
  localidad?: string | null;
  direccion?: string | null;
  censo: number;
  /** Candidaturas del escrutinio municipal del concejo de la mesa (puede faltar). */
  candidaturasMunicipales?: Candidatura[];
  /** Fotos de acta que este usuario ya subió al servidor, por tipo (puede faltar = ninguna). */
  actas?: Record<string, number>;
  /** Tipos cuyo dato fijó coordinación: el interventor ya no puede cambiarlos (puede faltar = ninguno). */
  bloqueados?: string[];
  /** Valores que puso coordinación, por tipo (para mostrarlos en solo lectura). */
  datosCoordinacion?: Record<string, DatosCoordinacion>;
  /** Constitución de la mesa ya guardada en el servidor (null o ausente = sin dato). */
  constitucion?: ConstitucionServidor | null;
}

/** Constitución de la mesa tal como la devuelve GET /mis-mesas. */
export interface ConstitucionServidor {
  constituida: boolean;
  /** HH:mm (puede venir con segundos o faltar si no se constituyó). */
  hora?: string | null;
  observaciones?: string | null;
  /** Coordinación la fijó: solo lectura para el interventor. */
  deCoordinacion?: boolean;
}

export interface DatosCoordinacion {
  votantes: number;
  votosBlancos?: number | null;
  votosNulos?: number | null;
  votosCandidaturas?: Record<string, number> | null;
}

export const AVISO_COORDINACION = 'Dato introducido por coordinación. Ya no se puede modificar desde la app.';

export const estaBloqueado = (mesa: Mesa | undefined, tipo: TipoEnvio): boolean => !!mesa?.bloqueados?.includes(tipo);

export const datosDeCoordinacion = (mesa: Mesa | undefined, tipo: TipoEnvio): DatosCoordinacion | undefined =>
  mesa?.datosCoordinacion?.[tipo];

export interface Candidatura {
  siglas: string;
  nombre: string;
  orden: number;
}

export type Perfil = 'INTERVENTOR' | 'APODERADO' | 'COORDINACION' | 'COORDINADOR_ZONA';

export const ETIQUETA_PERFIL: Record<Perfil, string> = {
  INTERVENTOR: 'Interventor',
  APODERADO: 'Apoderado',
  COORDINACION: 'Coordinación',
  COORDINADOR_ZONA: 'Coordinador de zona',
};

export interface ConcejoApoderado {
  ine: string;
  nombre: string;
}

export interface MisMesas {
  mesas: Mesa[];
  candidaturas: Candidatura[];
  /** Perfil del usuario (puede faltar = INTERVENTOR). */
  perfil?: Perfil;
  /** Concejos del apoderado (puede faltar = ninguno). */
  concejos?: ConcejoApoderado[];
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
