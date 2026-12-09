import { Bloque, Candidatura, HORAS, HoraParticipacion, Mesa, TipoPendiente } from '../modelo';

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

/** Avance del escrutinio municipal de un ámbito (Asturias, circunscripción o concejo). */
export function progresoMunicipal(b: Bloque): Progreso {
  const mesas = b.mesasEscrutadasMunicipal ?? 0;
  return {
    mesas,
    mesasTotal: b.mesas,
    pctMesas: porcentaje(mesas, b.mesas),
    pctCenso: porcentaje(b.censoEscrutadoMunicipal ?? 0, b.censo),
  };
}

export interface ParticipacionHora {
  /** Porcentaje de votantes sobre el censo de las mesas que han comunicado; null si ninguna lo ha hecho. */
  pct: number | null;
  mesas: number;
  mesasTotal: number;
}

export function participacion(b: Bloque, hora: HoraParticipacion): ParticipacionHora {
  const votantes = (hora === 12 ? b.votantes12 : hora === 14 ? b.votantes14 : hora === 16 ? b.votantes16 : b.votantes18) ?? 0;
  const censo = (hora === 12 ? b.censo12 : hora === 14 ? b.censo14 : hora === 16 ? b.censo16 : b.censo18) ?? 0;
  const mesas = (hora === 12 ? b.mesas12 : hora === 14 ? b.mesas14 : hora === 16 ? b.mesas16 : b.mesas18) ?? 0;
  return { pct: censo > 0 ? (100 * votantes) / censo : null, mesas, mesasTotal: b.mesas };
}

/** Participación de las cuatro horas, en orden. */
export function participaciones(b: Bloque): { hora: HoraParticipacion; datos: ParticipacionHora }[] {
  return HORAS.map((hora) => ({ hora, datos: participacion(b, hora) }));
}

/** La última hora con datos (la más tardía con porcentaje), o null si ninguna. */
export function ultimaParticipacion(b: Bloque): { hora: HoraParticipacion; pct: number } | null {
  const con = participaciones(b).filter((p) => p.datos.pct !== null);
  const u = con[con.length - 1];
  return u ? { hora: u.hora, pct: u.datos.pct as number } : null;
}

/** Valor de participación de una mesa a una hora (null si no lo ha comunicado). */
export function participacionMesa(m: Mesa, hora: HoraParticipacion): number | null {
  return (hora === 12 ? m.p12 : hora === 14 ? m.p14 : hora === 16 ? m.p16 : m.p18) ?? null;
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
    case 'PARTICIPACION_12':
      return m.p12 == null;
    case 'PARTICIPACION_14':
      return m.p14 == null;
    case 'PARTICIPACION_16':
      return m.p16 == null;
    case 'PARTICIPACION_18':
      return m.p18 == null;
    case 'ESCRUTINIO':
      return m.escrutinio == null;
    case 'ESCRUTINIO_MUNICIPAL':
      return m.escrutinioMunicipal == null;
    case 'CONSTITUCION':
      return m.constitucion == null || m.constitucion === 'SIN_DATO';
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
