import { Bloque, Candidatura, Circunscripcion, ConcejoApi, Reparto } from '../modelo';
import { filasResultado, masVotada, normalizar, participacion, progresoEscrutinio, ParticipacionHora, votosValidos } from './calculos';

export const BARRERA_CONCEJALES = 5;

export type CriterioResumen = 'nombre' | 'escrutado' | 'concejales';

/** Concejo con su circunscripción y una clave estable (`Circunscripción|Concejo`). */
export interface ConcejoEnCirc {
  clave: string;
  circunscripcion: string;
  concejo: ConcejoApi;
}

/** Un concejo del panel como bloque de totales (en el concejo `mesas` es la lista, aquí pasa a ser su número). */
export function bloqueDe(co: ConcejoApi): Bloque {
  return { ...co, mesas: co.mesas.length };
}

/**
 * Escrutinio municipal de un concejo como bloque de totales: mesas y censo del concejo,
 * y votos, blancos y nulos municipales. Sin datos municipales, todo a cero.
 */
export function bloqueMunicipal(co: ConcejoApi): Bloque {
  const m = co.municipal;
  return {
    ...bloqueDe(co),
    mesasEscrutadas: m?.mesasEscrutadas ?? 0,
    censoEscrutado: m?.censoEscrutado ?? 0,
    votantes: m?.votantes ?? 0,
    blancos: m?.blancos ?? 0,
    nulos: m?.nulos ?? 0,
    votos: m?.votos ?? {},
  };
}

/** Candidaturas municipales del concejo en el orden oficial. */
export function candidaturasMunicipalesDe(co: ConcejoApi): Candidatura[] {
  return [...(co.candidaturasMunicipales ?? [])].sort((a, b) => a.orden - b.orden);
}

export function concejosPlanos(circs: Circunscripcion[]): ConcejoEnCirc[] {
  return circs.flatMap((c) =>
    c.concejos.map((concejo) => ({ clave: `${c.nombre}|${concejo.nombre}`, circunscripcion: c.nombre, concejo })),
  );
}

export interface FilaResumen {
  clave: string;
  nombre: string;
  circunscripcion: string;
  /** % de mesas con escrutinio municipal. */
  pctEscrutado: number;
  lider: { siglas: string; pct: number } | null;
  concejales: number | null;
  /** Concejales por candidatura municipal (solo las que tienen alguno), en el orden oficial. */
  reparto: { siglas: string; concejales: number }[];
  /** Concejales de la primera fuerza (0 si no hay reparto). */
  concejalesLider: number;
}

export function resumenConcejos(circs: Circunscripcion[]): FilaResumen[] {
  return concejosPlanos(circs).map(({ clave, circunscripcion, concejo }) => {
    const orden = candidaturasMunicipalesDe(concejo).map((c) => c.siglas);
    const b = bloqueMunicipal(concejo);
    const lider = masVotada(b);
    const esc = concejo.repartoConcejales?.escanos ?? {};
    const reparto = orden.filter((s) => (esc[s] ?? 0) > 0).map((s) => ({ siglas: s, concejales: esc[s] }));
    return {
      clave,
      nombre: concejo.nombre,
      circunscripcion,
      pctEscrutado: progresoEscrutinio(b).pctMesas,
      lider: lider ? { siglas: lider.siglas, pct: lider.pct } : null,
      concejales: concejo.concejales ?? null,
      reparto,
      concejalesLider: lider ? (esc[lider.siglas] ?? 0) : 0,
    };
  });
}

/** Filtra por nombre (sin mayúsculas ni tildes) y ordena. El nombre ordena A-Z; los demás criterios, de mayor a menor. */
export function ordenarResumen(
  filas: FilaResumen[],
  criterio: CriterioResumen,
  ascendente: boolean,
  busqueda = '',
): FilaResumen[] {
  const q = normalizar(busqueda);
  const collator = new Intl.Collator('es');
  const res = filas.filter((f) => !q || normalizar(f.nombre).includes(q));
  const valor = (f: FilaResumen) =>
    criterio === 'escrutado' ? f.pctEscrutado : criterio === 'concejales' ? f.concejalesLider : 0;
  res.sort((a, b) => {
    const base = criterio === 'nombre' ? collator.compare(a.nombre, b.nombre) : valor(a) - valor(b);
    return (ascendente ? base : -base) || collator.compare(a.nombre, b.nombre);
  });
  return res;
}

export interface FilaFicha {
  siglas: string;
  nombre: string;
  votos: number;
  pct: number;
  concejales: number;
  /** false si tiene votos pero no llega a la barrera del 5 %. */
  supera: boolean;
}

export interface Ficha {
  clave: string;
  nombre: string;
  circunscripcion: string;
  ine: string | null;
  concejales: number | null;
  mesas: number;
  /** Escrutinio municipal. */
  mesasEscrutadas: number;
  pctMesas: number;
  pctCenso: number;
  p12: ParticipacionHora;
  p14: ParticipacionHora;
  p16: ParticipacionHora;
  p18: ParticipacionHora;
  /** Resultados municipales por candidatura del ayuntamiento. */
  filas: FilaFicha[];
  blancos: number;
  nulos: number;
  pctBlancos: number;
  /** Votos válidos municipales: candidaturas + blancos. */
  validos: number;
  reparto: Reparto | null;
  barrera: number;
  autonomico: FichaAutonomica;
}

/** Voto autonómico en el concejo (sin concejales). */
export interface FichaAutonomica {
  mesasEscrutadas: number;
  pctMesas: number;
  filas: { siglas: string; nombre: string; votos: number; pct: number }[];
  blancos: number;
  nulos: number;
  pctBlancos: number;
  validos: number;
}

/** Ficha de un concejo por su clave; null si ya no existe en el panel. */
export function fichaConcejo(
  circs: Circunscripcion[],
  candidaturas: Candidatura[],
  clave: string,
  barrera = BARRERA_CONCEJALES,
): Ficha | null {
  const c = concejosPlanos(circs).find((x) => x.clave === clave);
  if (!c) return null;
  const co = c.concejo;
  const b = bloqueDe(co);
  const m = bloqueMunicipal(co);
  const reparto = co.repartoConcejales ?? null;
  const supera = new Set(reparto?.superanBarrera ?? []);
  const validos = votosValidos(m);
  const p = progresoEscrutinio(m);
  const validosAut = votosValidos(b);
  return {
    clave,
    nombre: co.nombre,
    circunscripcion: c.circunscripcion,
    ine: co.ine ?? null,
    concejales: co.concejales ?? null,
    mesas: b.mesas,
    mesasEscrutadas: m.mesasEscrutadas,
    pctMesas: p.pctMesas,
    pctCenso: p.pctCenso,
    p12: participacion(b, 12),
    p14: participacion(b, 14),
    p16: participacion(b, 16),
    p18: participacion(b, 18),
    filas: filasResultado(m, candidaturasMunicipalesDe(co), reparto?.escanos).map((f) => ({
      siglas: f.siglas,
      nombre: f.nombre,
      votos: f.votos,
      pct: f.pct,
      concejales: f.escanos,
      supera: validos === 0 || f.votos === 0 || !reparto || supera.has(f.siglas),
    })),
    blancos: m.blancos,
    nulos: m.nulos,
    pctBlancos: validos > 0 ? (100 * m.blancos) / validos : 0,
    validos,
    reparto,
    barrera,
    autonomico: {
      mesasEscrutadas: b.mesasEscrutadas,
      pctMesas: progresoEscrutinio(b).pctMesas,
      filas: filasResultado(b, candidaturas).map((f) => ({ siglas: f.siglas, nombre: f.nombre, votos: f.votos, pct: f.pct })),
      blancos: b.blancos,
      nulos: b.nulos,
      pctBlancos: validosAut > 0 ? (100 * b.blancos) / validosAut : 0,
      validos: validosAut,
    },
  };
}
