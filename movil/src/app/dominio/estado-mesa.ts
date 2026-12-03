import { Envio, Mesa, TIPOS, TipoEnvio, estaBloqueado } from './modelos';

export type ClaseEstado = 'sin' | 'pendiente' | 'enviado' | 'rechazado' | 'bloqueado';

export interface ChipTipo {
  tipo: TipoEnvio;
  corto: string;
  clase: ClaseEstado;
}

const CORTO: Record<TipoEnvio, string> = {
  PARTICIPACION_12: '12h',
  PARTICIPACION_14: '14h',
  PARTICIPACION_16: '16h',
  PARTICIPACION_18: '18h',
  ESCRUTINIO: 'Esc',
  ESCRUTINIO_MUNICIPAL: 'Mun',
};

/** Último envío de cada mesa y tipo, indexado por mesa (se recalcula una vez para toda la lista). */
export function ultimosPorMesa(envios: readonly Envio[]): Map<string, Map<TipoEnvio, Envio>> {
  const r = new Map<string, Map<TipoEnvio, Envio>>();
  for (const e of envios) {
    let m = r.get(e.mesa);
    if (!m) r.set(e.mesa, (m = new Map()));
    m.set(e.tipo, e); // están por orden de creación: el último gana
  }
  return r;
}

export function claseDeEnvio(e: Envio | undefined): ClaseEstado {
  if (!e) return 'sin';
  if (e.estado === 'enviado') return 'enviado';
  if (e.estado === 'rechazado') return 'rechazado';
  return 'pendiente'; // pendiente y aceptado
}

/** Una pastilla por tipo con lo que se ha enviado ya desde este móvil (o fijó coordinación). */
export function chipsDeMesa(mesa: Mesa, ultimos: Map<TipoEnvio, Envio> | undefined): ChipTipo[] {
  return TIPOS.map((tipo) => ({
    tipo,
    corto: CORTO[tipo],
    clase: estaBloqueado(mesa, tipo) ? 'bloqueado' : claseDeEnvio(ultimos?.get(tipo)),
  }));
}

/** Minúsculas y sin acentos, para buscar sin preocuparse de ellos. */
export const normalizar = (t: string | null | undefined): string =>
  (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** La mesa guarda el concejo por nombre: se une a los del apoderado por nombre normalizado. */
export const mismoConcejo = (a: string, b: string): boolean => normalizar(a) === normalizar(b);

/** Filtra por código, local o localidad (todas las palabras deben aparecer). */
export function filtrarMesas(mesas: readonly Mesa[], consulta: string): Mesa[] {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return [...mesas];
  return mesas.filter((m) => {
    const pajar = normalizar(`${m.codigo} ${m.colegio} ${m.localidad ?? ''}`);
    return palabras.every((p) => pajar.includes(p));
  });
}
