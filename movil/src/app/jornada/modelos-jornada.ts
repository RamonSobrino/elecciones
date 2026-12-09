/** Categorías de incidencia, tal como las define el servidor (docs/zonas-y-jornada.md). */
export type CategoriaIncidencia =
  | 'APERTURA_RETRASADA'
  | 'FALTA_MIEMBROS_MESA'
  | 'FALTA_PAPELETAS_SOBRES'
  | 'CABINA_ACCESIBILIDAD'
  | 'PROPAGANDA_COACCION'
  | 'ALTERCADO'
  | 'INTERVENTOR_IMPEDIDO'
  | 'CENSO_IDENTIFICACION'
  | 'RECLAMACION_PROTESTA'
  | 'OTRA';

export const ETIQUETA_CATEGORIA: Record<CategoriaIncidencia, string> = {
  APERTURA_RETRASADA: 'Apertura retrasada',
  FALTA_MIEMBROS_MESA: 'Faltan miembros de la mesa',
  FALTA_PAPELETAS_SOBRES: 'Faltan papeletas o sobres',
  CABINA_ACCESIBILIDAD: 'Cabina o accesibilidad',
  PROPAGANDA_COACCION: 'Propaganda o coacción',
  ALTERCADO: 'Altercado',
  INTERVENTOR_IMPEDIDO: 'Interventor impedido',
  CENSO_IDENTIFICACION: 'Censo o identificación',
  RECLAMACION_PROTESTA: 'Reclamación o protesta',
  OTRA: 'Otra',
};

export const CATEGORIAS = Object.keys(ETIQUETA_CATEGORIA) as CategoriaIncidencia[];

export type Gravedad = 'BAJA' | 'MEDIA' | 'ALTA';
export const GRAVEDADES: Gravedad[] = ['BAJA', 'MEDIA', 'ALTA'];
export const ETIQUETA_GRAVEDAD: Record<Gravedad, string> = { BAJA: 'Baja', MEDIA: 'Media', ALTA: 'Alta' };

export type EstadoIncidencia = 'ABIERTA' | 'EN_GESTION' | 'RESUELTA';
export const ETIQUETA_ESTADO_INCIDENCIA: Record<EstadoIncidencia, string> = {
  ABIERTA: 'Abierta',
  EN_GESTION: 'En gestión',
  RESUELTA: 'Resuelta',
};

export const LIMITE_DESCRIPCION = 1000;
export const LIMITE_OBSERVACIONES = 500;
/** Límite de la descripción de un «otro documento» (columna descripcion VARCHAR(200)). */
export const LIMITE_DESCRIPCION_DOCUMENTO = 200;

/** Incidencia tal como la devuelve GET /mis-incidencias. */
export interface IncidenciaServidor {
  id?: number;
  uuidCliente?: string;
  mesa: string;
  categoria: CategoriaIncidencia | string;
  gravedad: Gravedad | string;
  descripcion: string;
  estado: EstadoIncidencia | string;
  /** Última nota de coordinación (la respuesta al interventor). */
  nota?: string | null;
  recibidaEn?: string;
  actualizadaEn?: string;
  /** Fotos ya guardadas en el servidor para esta incidencia. */
  fotos?: number;
  creadaEnMovil?: string;
}

export interface DatosConstitucion {
  mesa: string;
  constituida: boolean;
  /** HH:mm; obligatoria si constituida. */
  hora?: string;
  observaciones?: string;
}

export interface DatosIncidencia {
  mesa: string;
  categoria: CategoriaIncidencia;
  gravedad: Gravedad;
  descripcion: string;
}

export type EstadoOperacion = 'pendiente' | 'enviado' | 'rechazado';

interface BaseOperacion {
  uuidCliente: string;
  creadoEnMovil: string;
  /** Número correlativo local: fija el orden de envío. */
  secuencia: number;
  /** Quien la creó (nombre de la sesión). */
  usuario: string;
  estado: EstadoOperacion;
  intentos: number;
  proximoIntento?: number;
  ultimoError?: string;
  /** Motivos del rechazo, tal como los da el servidor. */
  errores?: string[];
  /** Código HTTP del rechazo (409 = dato fijado por coordinación o uuid usado con otros datos). */
  estadoHttp?: number;
  enviadoEn?: string;
}

export interface OperacionConstitucion extends BaseOperacion, DatosConstitucion {
  clase: 'CONSTITUCION';
}

export interface OperacionIncidencia extends BaseOperacion, DatosIncidencia {
  clase: 'INCIDENCIA';
}

/** Lo que viaja por la cola de jornada: constitución de mesa e incidencias (mismo uuidCliente en cada reintento). */
export type Operacion = OperacionConstitucion | OperacionIncidencia;

/** Respuesta del canal: como la de los envíos, sin 202 (el servidor guarda de forma síncrona). */
export type RespuestaOperacion =
  | { resultado: 'enviado' }
  | { resultado: 'rechazado'; errores: string[]; estado: number }
  | { resultado: 'sesion-caducada' }
  | { resultado: 'reintentar'; motivo: string };

/** Hora actual como HH:mm. */
export function horaActual(d: Date = new Date()): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Recorta «HH:mm:ss» a «HH:mm». */
export const horaCorta = (hora: string | null | undefined): string => (hora ?? '').slice(0, 5);

export const esHoraValida = (hora: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(hora);

/** Errores de un formulario de constitución (vacío = válido). */
export function validarConstitucion(constituida: boolean | null, hora: string, observaciones: string): string[] {
  const errores: string[] = [];
  if (constituida === null) errores.push('Indica si la mesa se ha constituido.');
  if (constituida === true && !esHoraValida(hora)) errores.push('Indica la hora de constitución (HH:mm).');
  if (observaciones.length > LIMITE_OBSERVACIONES) errores.push(`Las observaciones no pueden pasar de ${LIMITE_OBSERVACIONES} caracteres.`);
  return errores;
}

/** Errores de un formulario de incidencia (vacío = válido). */
export function validarIncidencia(categoria: string, gravedad: string, descripcion: string): string[] {
  const errores: string[] = [];
  if (!CATEGORIAS.includes(categoria as CategoriaIncidencia)) errores.push('Elige la categoría.');
  if (!GRAVEDADES.includes(gravedad as Gravedad)) errores.push('Elige la gravedad.');
  const d = descripcion.trim();
  if (!d) errores.push('Describe lo que pasa.');
  else if (d.length > LIMITE_DESCRIPCION) errores.push(`La descripción no puede pasar de ${LIMITE_DESCRIPCION} caracteres.`);
  return errores;
}
