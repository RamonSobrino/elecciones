/** Contrato de la API de coordinación (ver docs/dashboard.md). */

export interface Candidatura {
  siglas: string;
  nombre: string;
  orden: number;
}

/** Totales comunes a todos los ámbitos (Asturias, circunscripción y concejo). */
export interface BloqueBase {
  censo: number;
  mesas14: number;
  censo14: number;
  votantes14: number;
  mesas18: number;
  censo18: number;
  votantes18: number;
  mesasEscrutadas: number;
  censoEscrutado: number;
  votantes: number;
  blancos: number;
  nulos: number;
  votos: Record<string, number>;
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
}

export interface Mesa {
  codigo: string;
  colegio: string;
  censo: number;
  p14: number | null;
  p18: number | null;
  escrutinio: Escrutinio | null;
}

/** En el concejo, `mesas` es el array de mesas (su número es `mesas.length`). */
export interface ConcejoApi extends BloqueBase {
  nombre: string;
  mesas: Mesa[];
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
  candidaturas: Candidatura[];
  asturias: Asturias;
  circunscripciones: Circunscripcion[];
}

export type TipoPendiente = 'PARTICIPACION_14' | 'PARTICIPACION_18' | 'ESCRUTINIO';

export interface InterventorPendiente {
  nombre: string;
  telefono: string;
}

export interface MesaPendiente {
  codigo: string;
  concejo: string;
  colegio: string;
  interventores: InterventorPendiente[];
}

export type EstadoConexion = 'en directo' | 'reconectando' | 'sin conexión';
