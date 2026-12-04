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
  /** Fotos de actas subidas, por tipo (ESCRUTINIO, ESCRUTINIO_MUNICIPAL). Puede faltar en servidores antiguos. */
  actas?: Record<string, number> | null;
}

/** En el concejo, `mesas` es el array de mesas (su número es `mesas.length`). */
export interface ConcejoApi extends BloqueBase {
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

export interface Circunscripcion extends Bloque {
  nombre: string;
  escanosEnJuego: number;
  barrera: number;
  reparto: Reparto;
  concejos: ConcejoApi[];
}

export interface Asturias extends Bloque {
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
}

export type TipoPendiente = 'PARTICIPACION_12' | 'PARTICIPACION_14' | 'PARTICIPACION_16' | 'PARTICIPACION_18' | 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL';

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
