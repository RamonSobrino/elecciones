/** Contrato de la API de coordinación (ver docs/dashboard.md). */

export interface Candidatura {
  siglas: string;
  nombre: string;
  orden: number;
}

/** Totales comunes a todos los ámbitos (Asturias, circunscripción y concejo). */
export interface BloqueBase {
  censo: number;
  mesas12?: number;
  censo12?: number;
  votantes12?: number;
  mesas14: number;
  censo14: number;
  votantes14: number;
  mesas16?: number;
  censo16?: number;
  votantes16?: number;
  mesas18: number;
  censo18: number;
  votantes18: number;
  mesasEscrutadas: number;
  censoEscrutado: number;
  votantes: number;
  blancos: number;
  nulos: number;
  votos: Record<string, number>;
  /** Mesas con escrutinio municipal y su censo. */
  mesasEscrutadasMunicipal?: number;
  censoEscrutadoMunicipal?: number;
}

/** Asturias y circunscripciones: `mesas` es el número de mesas. En los concejos `mesas` es la lista de mesas. */
export interface Bloque extends BloqueBase {
  mesas: number;
}

export interface Escrutinio {
  votantes: number;
  blancos: number;
  nulos: number;
  votos: Record<string, number>;
  version?: number;
  recibidoEn?: string;
  /** El dato lo fijó coordinación (el interventor ya no puede cambiarlo). */
  porCoordinacion?: boolean;
}

export interface Mesa {
  codigo: string;
  /** Nombre del local electoral. */
  colegio: string;
  /** Pueblo o barrio del local. */
  localidad?: string | null;
  direccion?: string | null;
  censo: number;
  p12?: number | null;
  p14: number | null;
  p16?: number | null;
  p18: number | null;
  /** Autonómico. */
  escrutinio: Escrutinio | null;
  /** Municipal (ayuntamiento de la mesa). */
  escrutinioMunicipal?: Escrutinio | null;
  /** Tipos de dato (TipoPendiente) introducidos por coordinación y bloqueados para el interventor. */
  fijadosPorCoordinacion?: string[];
  /** Documentos subidos, por tipo (ESCRUTINIO, ESCRUTINIO_MUNICIPAL, CONSTITUCION, INCIDENCIA, OTRO). Puede faltar en servidores antiguos. */
  actas?: Record<string, number> | null;
  /** Constitución de la mesa; puede faltar en servidores antiguos. */
  constitucion?: EstadoConstitucion | null;
  /** Semáforo de cobertura y su motivo. */
  cobertura?: Cobertura | null;
  motivo?: string | null;
  /** Incidencias abiertas de la mesa. */
  incidenciasAbiertas?: number | null;
}

export type EstadoConstitucion = 'CONSTITUIDA' | 'NO_CONSTITUIDA' | 'SIN_DATO';
export type Cobertura = 'VERDE' | 'AMBAR' | 'ROJO';

/** Totales de constitución de un ámbito. El servidor puede nombrar los campos de varias formas: ver `totalesConstitucion`. */
export interface ConstitucionTotales {
  constituidas?: number;
  noConstituidas?: number;
  sinDato?: number;
  [otro: string]: unknown;
}

export interface CoberturaTotales {
  verde: number;
  ambar: number;
  rojo: number;
}

/** Incidencias de un ámbito por estado y gravedad (ver `resumenIncidencias` para los formatos admitidos). */
export type IncidenciasTotales = Record<string, unknown>;

export interface HoraComparativa {
  /** "14", "18" (u otra hora; "12" y "16" sin referencia) o "FINAL". */
  hora: string;
  /** % de participación actual (de las mesas informadas). */
  actual: number | null;
  /** % de la referencia (2023) en los mismos concejos; null si no hay referencia. */
  referencia: number | null;
  /** Diferencia en puntos. */
  diferencia: number | null;
  mesasInformadas: number;
}

export interface Comparativa {
  eleccion: string;
  horas: HoraComparativa[];
}

/** Campos de jornada comunes a Asturias, circunscripción, zona y concejo (todos opcionales: servidor antiguo). */
export interface DatosJornada {
  constitucion?: ConstitucionTotales | null;
  cobertura?: CoberturaTotales | null;
  incidencias?: IncidenciasTotales | null;
  comparativa?: Comparativa | null;
}

/** En el concejo, `mesas` es el array de mesas (su número es `mesas.length`). */
export interface ConcejoApi extends BloqueBase, DatosJornada {
  nombre: string;
  /** Código INE del concejo; null si no está en la tabla de concejos del servidor. */
  ine?: string | null;
  /** Concejales legales del ayuntamiento; null si se desconocen. */
  concejales?: number | null;
  /** Candidaturas del ayuntamiento (escrutinio municipal). */
  candidaturasMunicipales?: Candidatura[];
  /** Totales del escrutinio municipal del concejo. */
  municipal?: Municipal;
  /** Concejales con el escrutinio municipal (D'Hondt, barrera 5 %); null si no hay concejales. */
  repartoConcejales?: Reparto | null;
  mesas: Mesa[];
}

export interface Municipal {
  mesasEscrutadas: number;
  censoEscrutado: number;
  votantes: number;
  blancos: number;
  nulos: number;
  votos: Record<string, number>;
}

export interface CocienteEscano {
  siglas: string;
  cociente: number;
  votosQueFaltan?: number;
}

export interface Reparto {
  escanos: Record<string, number>;
  validos: number;
  votosBarrera: number;
  superanBarrera: string[];
  ultimoEscano: CocienteEscano | null;
  siguiente: CocienteEscano | null;
}

export interface Circunscripcion extends Bloque, DatosJornada {
  nombre: string;
  escanosEnJuego: number;
  barrera: number;
  reparto: Reparto;
  concejos: ConcejoApi[];
}

export interface Asturias extends Bloque, DatosJornada {
  escanos: Record<string, number>;
}

export interface Panel {
  version: number;
  generadoEn: string;
  /** Barrera (%) del reparto de concejales; 5 si el servidor no la envía. */
  barreraConcejales?: number;
  candidaturas: Candidatura[];
  asturias: Asturias;
  circunscripciones: Circunscripcion[];
  /** `null` para un coordinador de zona (sin hemiciclo ni reparto autonómico); ausente en servidores antiguos. */
  resultados?: unknown | null;
  /** Resumen por zona (para coordinación central). */
  zonas?: ZonaPanel[];
}

/** Zona dentro del panel: totales y datos de jornada. */
export interface ZonaPanel extends DatosJornada {
  id?: number;
  codigo?: string;
  nombre: string;
  mesas?: number;
  censo?: number;
  mesasEscrutadas?: number;
  concejos?: unknown[];
  [otro: string]: unknown;
}

export type Perfil = 'COORDINACION' | 'COORDINADOR_ZONA';

export interface ZonaRef {
  id: number;
  nombre: string;
}

/** Datos de una mesa que coordinación puede introducir o corregir. */
export type TipoDato = 'PARTICIPACION_12' | 'PARTICIPACION_14' | 'PARTICIPACION_16' | 'PARTICIPACION_18' | 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL';

/** Tipos de la lista de pendientes: los datos más la constitución de la mesa. */
export type TipoPendiente = TipoDato | 'CONSTITUCION';

export type HoraParticipacion = 12 | 14 | 16 | 18;
export const HORAS: HoraParticipacion[] = [12, 14, 16, 18];

export interface InterventorPendiente {
  nombre: string;
  telefono: string;
  /** INTERVENTOR o APODERADO (los servidores antiguos no lo mandan: se trata como interventor). */
  perfil?: 'INTERVENTOR' | 'APODERADO';
}

export interface MesaPendiente {
  codigo: string;
  concejo: string;
  colegio: string;
  localidad?: string | null;
  interventores: InterventorPendiente[];
}

export type EstadoConexion = 'en directo' | 'reconectando' | 'sin conexión';
