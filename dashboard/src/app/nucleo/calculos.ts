import { Bloque, Candidatura, Mesa, TipoPendiente } from '../modelo';

const formatoEntero = new Intl.NumberFormat('es-ES');

export function porcentaje(parte: number, total: number): number {
  return total > 0 ? (100 * parte) / total : 0;
}

export function formatoNumero(n: number): string {
  return formatoEntero.format(n);
}

/** "12,3 %" con los decimales indicados (coma decimal). */
export function formatoPorcentaje(n: number, decimales = 1): string {
  return `${n.toLocaleString('es-ES', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })} %`;
}

/** Votos válidos: suma de candidaturas + blancos. */
export function votosValidos(b: Pick<Bloque, 'votos' | 'blancos'>): number {
  return Object.values(b.votos ?? {}).reduce((a, v) => a + v, 0) + (b.blancos ?? 0);
}

export interface Progreso {
  mesas: number;
  mesasTotal: number;
  pctMesas: number;
  pctCenso: number;
}

/** Avance del escrutinio: mesas escrutadas y censo de esas mesas sobre el total. */
export function progresoEscrutinio(b: Bloque): Progreso {
  return {
    mesas: b.mesasEscrutadas,
    mesasTotal: b.mesas,
    pctMesas: porcentaje(b.mesasEscrutadas, b.mesas),
    pctCenso: porcentaje(b.censoEscrutado, b.censo),
  };
}

export interface ParticipacionHora {
  /** Porcentaje de votantes sobre el censo de las mesas que han comunicado; null si ninguna lo ha hecho. */
  pct: number | null;
  mesas: number;
  mesasTotal: number;
}

export function participacion(b: Bloque, hora: 14 | 18): ParticipacionHora {
  const votantes = hora === 14 ? b.votantes14 : b.votantes18;
  const censo = hora === 14 ? b.censo14 : b.censo18;
  const mesas = hora === 14 ? b.mesas14 : b.mesas18;
  return { pct: censo > 0 ? (100 * votantes) / censo : null, mesas, mesasTotal: b.mesas };
}

export interface FilaResultado {
  siglas: string;
  nombre: string;
  votos: number;
  pct: number;
  escanos: number;
}

/** Resultados por candidatura (en el orden oficial), con porcentaje sobre votos válidos. */
export function filasResultado(
  b: Bloque,
  candidaturas: Candidatura[],
  escanos: Record<string, number> = {},
): FilaResultado[] {
  const validos = votosValidos(b);
  return [...candidaturas]
    .sort((x, y) => x.orden - y.orden)
    .map((c) => {
      const votos = b.votos?.[c.siglas] ?? 0;
      return { siglas: c.siglas, nombre: c.nombre, votos, pct: porcentaje(votos, validos), escanos: escanos[c.siglas] ?? 0 };
    });
}

/** Candidatura más votada de un ámbito, o null si no hay votos. */
export function masVotada(b: Bloque): { siglas: string; votos: number; pct: number } | null {
  let mejor: { siglas: string; votos: number } | null = null;
  for (const [siglas, votos] of Object.entries(b.votos ?? {})) {
    if (votos > 0 && (!mejor || votos > mejor.votos)) mejor = { siglas, votos };
  }
  return mejor ? { ...mejor, pct: porcentaje(mejor.votos, votosValidos(b)) } : null;
}

/** ¿Falta el dato de este tipo en la mesa? */
export function estaPendiente(m: Mesa, tipo: TipoPendiente): boolean {
  switch (tipo) {
    case 'PARTICIPACION_14':
      return m.p14 == null;
    case 'PARTICIPACION_18':
      return m.p18 == null;
    case 'ESCRUTINIO':
      return m.escrutinio == null;
  }
}

/** Texto sin mayúsculas ni tildes para buscar. */
export function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const formatoHora = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export function horaLocal(fecha: Date): string {
  return formatoHora.format(fecha);
}
