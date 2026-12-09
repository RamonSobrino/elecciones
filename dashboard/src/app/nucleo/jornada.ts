/** Cálculos puros de la pestaña Jornada: constitución, cobertura y participación frente a la referencia (2023). */
import {
  Cobertura,
  CoberturaTotales,
  Comparativa,
  ConcejoApi,
  ConstitucionTotales,
  DatosJornada,
  EstadoConstitucion,
  HoraComparativa,
  IncidenciasTotales,
  Mesa,
  Panel,
} from '../modelo';
import { formatoNumero } from './calculos';

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// ---------- Constitución ----------

export interface TotalesConstitucion {
  constituidas: number;
  noConstituidas: number;
  sinDato: number;
}

/** Acepta `constituidas`/`constituida`, `noConstituidas`/`noConstituida` y `sinDato`; si falta `sinDato`, lo deduce de `mesas`. */
export function totalesConstitucion(c: ConstitucionTotales | null | undefined, mesas?: number): TotalesConstitucion {
  const constituidas = num(c?.['constituidas'] ?? c?.['constituida'] ?? c?.['CONSTITUIDA']);
  const noConstituidas = num(c?.['noConstituidas'] ?? c?.['noConstituida'] ?? c?.['NO_CONSTITUIDA']);
  const dado = c?.['sinDato'] ?? c?.['SIN_DATO'];
  const sinDato = typeof dado === 'number' ? dado : Math.max(0, (mesas ?? constituidas + noConstituidas) - constituidas - noConstituidas);
  return { constituidas, noConstituidas, sinDato };
}

/** Totales de constitución contando las mesas de un concejo (por si el servidor no manda el agregado). */
export function constitucionDeMesas(mesas: Mesa[]): TotalesConstitucion {
  const t = { constituidas: 0, noConstituidas: 0, sinDato: 0 };
  for (const m of mesas) {
    if (m.constitucion === 'CONSTITUIDA') t.constituidas++;
    else if (m.constitucion === 'NO_CONSTITUIDA') t.noConstituidas++;
    else t.sinDato++;
  }
  return t;
}

export const TEXTO_CONSTITUCION: Record<EstadoConstitucion, string> = {
  CONSTITUIDA: 'Constituida',
  NO_CONSTITUIDA: 'No constituida',
  SIN_DATO: 'Sin dato de constitución',
};

/** Símbolo del estado (no solo color). */
export const ICONO_CONSTITUCION: Record<EstadoConstitucion, string> = {
  CONSTITUIDA: '✔',
  NO_CONSTITUIDA: '✖',
  SIN_DATO: '○',
};

export function estadoConstitucion(m: Pick<Mesa, 'constitucion'>): EstadoConstitucion {
  return m.constitucion === 'CONSTITUIDA' || m.constitucion === 'NO_CONSTITUIDA' ? m.constitucion : 'SIN_DATO';
}

// ---------- Cobertura ----------

export function totalesCobertura(c: CoberturaTotales | null | undefined): CoberturaTotales {
  return { verde: num(c?.verde), ambar: num(c?.ambar), rojo: num(c?.rojo) };
}

export const TEXTO_COBERTURA: Record<Cobertura, string> = {
  VERDE: 'Cubierta',
  AMBAR: 'Cobertura parcial',
  ROJO: 'Sin cobertura',
};

/** Símbolo distinto por estado para que no dependa solo del color. */
export const ICONO_COBERTURA: Record<Cobertura, string> = {
  VERDE: '✔',
  AMBAR: '▲',
  ROJO: '✖',
};

export function estadoCobertura(valor: string | null | undefined): Cobertura | null {
  return valor === 'VERDE' || valor === 'AMBAR' || valor === 'ROJO' ? valor : null;
}

export interface PersonaContacto {
  nombre: string;
  telefono?: string | null;
}

/** Mesa de `GET /coordinacion/cobertura`. */
export interface MesaCobertura {
  /** Código de la mesa (el servidor puede llamarlo `codigo` o `mesa`). */
  codigo?: string;
  mesa?: string;
  concejo?: string;
  colegio?: string;
  localidad?: string | null;
  estado: Cobertura;
  motivo?: string | null;
  interventores?: PersonaContacto[];
  apoderados?: PersonaContacto[];
}

export function codigoMesaCobertura(m: MesaCobertura): string {
  return m.codigo ?? m.mesa ?? '';
}

/** Rojas primero, luego ámbar; dentro de cada grupo por concejo y código. */
export function ordenarCobertura(lista: MesaCobertura[]): MesaCobertura[] {
  const peso = (e: Cobertura) => (e === 'ROJO' ? 0 : e === 'AMBAR' ? 1 : 2);
  return [...lista].sort(
    (a, b) =>
      peso(a.estado) - peso(b.estado) ||
      (a.concejo ?? '').localeCompare(b.concejo ?? '', 'es') ||
      codigoMesaCobertura(a).localeCompare(codigoMesaCobertura(b)),
  );
}

// ---------- Incidencias del panel ----------

export interface ResumenIncidencias {
  abiertas: number;
  enGestion: number;
  resueltas: number;
  /** Sin resolver (abiertas + en gestión): lo que cuenta el servidor como `abiertas` y lo que se avisa en la pestaña. */
  sinResolver: number;
  /** Incidencias por gravedad (todos los estados). */
  baja: number;
  media: number;
  alta: number;
}

/**
 * Totales por estado y gravedad. Admite `{porEstado:{ABIERTA,..}, porGravedad:{ALTA,..}}`,
 * `{estado:{...}, gravedad:{...}}` y campos planos (`abiertas`, `enGestion`, `resueltas`).
 */
export function resumenIncidencias(i: IncidenciasTotales | null | undefined): ResumenIncidencias {
  const registro = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const estado = { ...registro(i), ...registro(i?.['porEstado']), ...registro(i?.['estado']) };
  const gravedad = { ...registro(i), ...registro(i?.['porGravedad']), ...registro(i?.['gravedad']) };
  const abiertas = num(estado['ABIERTA'] ?? estado['abiertas'] ?? estado['abierta']);
  const enGestion = num(estado['EN_GESTION'] ?? estado['enGestion']);
  return {
    abiertas,
    enGestion,
    sinResolver: abiertas + enGestion,
    resueltas: num(estado['RESUELTA'] ?? estado['resueltas'] ?? estado['resuelta']),
    baja: num(gravedad['BAJA'] ?? gravedad['baja']),
    media: num(gravedad['MEDIA'] ?? gravedad['media']),
    alta: num(gravedad['ALTA'] ?? gravedad['alta']),
  };
}

// ---------- Participación frente a la referencia ----------

/** Horas que muestra el panel; 12 y 16 h no tienen referencia oficial. */
export const HORAS_COMPARATIVA = ['12', '14', '16', '18', 'FINAL'];

export interface FilaComparativa {
  hora: string;
  texto: string;
  actual: number | null;
  referencia: number | null;
  diferencia: number | null;
  mesasInformadas: number;
  /** No hay referencia para esa hora (12 y 16 h, o el servidor no la manda). */
  sinReferencia: boolean;
}

export function textoHoraComparativa(hora: string): string {
  return hora.toUpperCase() === 'FINAL' ? 'Final' : `${hora} h`;
}

/** Una fila por hora (12, 14, 16, 18 y final), completando con «sin referencia» lo que el servidor no mande. */
export function filasComparativa(c: Comparativa | null | undefined): FilaComparativa[] {
  const porHora = new Map<string, HoraComparativa>();
  for (const h of c?.horas ?? []) porHora.set(String(h.hora).toUpperCase(), h);
  return HORAS_COMPARATIVA.map((hora) => {
    const h = porHora.get(hora);
    const referencia = h?.referencia ?? null;
    const diferencia = h?.diferencia ?? (h && h.actual != null && referencia != null ? h.actual - referencia : null);
    return {
      hora,
      texto: textoHoraComparativa(hora),
      actual: h?.actual ?? null,
      referencia,
      diferencia,
      mesasInformadas: h?.mesasInformadas ?? 0,
      sinReferencia: referencia === null,
    };
  });
}

/** «+1,2 pts», «−0,8 pts» (signo menos tipográfico) o null si no hay diferencia. */
export function textoDiferencia(d: number | null | undefined): string | null {
  if (d === null || d === undefined || !Number.isFinite(d)) return null;
  const abs = Math.abs(d).toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const redondeado = Math.round(d * 10) / 10;
  return `${redondeado > 0 ? '+' : redondeado < 0 ? '−' : ''}${abs} pts`;
}

export function claseDiferencia(d: number | null | undefined): 'sube' | 'baja' | 'igual' | 'nula' {
  if (d === null || d === undefined) return 'nula';
  const r = Math.round(d * 10) / 10;
  return r > 0 ? 'sube' : r < 0 ? 'baja' : 'igual';
}

/** Flecha acompañando al texto (no solo color). */
export function flechaDiferencia(d: number | null | undefined): string {
  const c = claseDiferencia(d);
  return c === 'sube' ? '▲' : c === 'baja' ? '▼' : c === 'igual' ? '＝' : '';
}

/** Última hora con diferencia calculada (la más tardía), o null. Sirve para la cabecera y las fichas. */
export function ultimaComparativa(c: Comparativa | null | undefined): FilaComparativa | null {
  const con = filasComparativa(c).filter((f) => f.diferencia !== null && f.actual !== null);
  return con.length ? con[con.length - 1] : null;
}

/** «14 h: +1,2 pts frente a Autonómicas 2023» o null. */
export function resumenDiferencia(c: Comparativa | null | undefined): string | null {
  const u = ultimaComparativa(c);
  const t = textoDiferencia(u?.diferencia);
  return u && t ? `${u.texto}: ${t} frente a ${c?.eleccion ?? '2023'}` : null;
}

// ---------- Tabla de la jornada por zona o por concejo ----------

export interface FilaJornada {
  clave: string;
  nombre: string;
  mesas: number;
  constitucion: TotalesConstitucion;
  cobertura: CoberturaTotales;
  incidenciasAbiertas: number;
  diferencia: FilaComparativa | null;
}

function filaDe(clave: string, nombre: string, mesas: number, d: DatosJornada): FilaJornada {
  return {
    clave,
    nombre,
    mesas,
    constitucion: totalesConstitucion(d.constitucion, mesas),
    cobertura: totalesCobertura(d.cobertura),
    incidenciasAbiertas: resumenIncidencias(d.incidencias).sinResolver,
    diferencia: ultimaComparativa(d.comparativa),
  };
}

export function filaConcejo(c: ConcejoApi): FilaJornada {
  const datos: DatosJornada = {
    ...c,
    constitucion: c.constitucion ?? { ...constitucionDeMesas(c.mesas) },
  };
  return filaDe(`c|${c.ine ?? c.nombre}`, c.nombre, c.mesas.length, datos);
}

/** Por zona (central, si el panel trae `zonas`) o por concejo (coordinador de zona, o servidor sin zonas). */
export function filasJornada(p: Panel, central: boolean): { titulo: 'Zona' | 'Concejo'; filas: FilaJornada[] } {
  if (central && p.zonas?.length) {
    return {
      titulo: 'Zona',
      filas: p.zonas.map((z, i) => filaDe(`z|${z.id ?? i}`, z.nombre, num(z.mesas), z)),
    };
  }
  return {
    titulo: 'Concejo',
    filas: p.circunscripciones.flatMap((c) => c.concejos).map(filaConcejo).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  };
}

export function textoMesas(n: number): string {
  return `${formatoNumero(n)} ${n === 1 ? 'mesa' : 'mesas'}`;
}

/** ¿Falta el resumen de jornada en el panel (servidor antiguo)? */
export function hayDatosJornada(p: Panel): boolean {
  const a = p.asturias;
  return !!(a.constitucion || a.cobertura || a.incidencias || a.comparativa);
}
