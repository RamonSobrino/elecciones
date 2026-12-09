export type EstadoIncidencia = 'ABIERTA' | 'EN_GESTION' | 'RESUELTA';
export type GravedadIncidencia = 'BAJA' | 'MEDIA' | 'ALTA';

export const ESTADOS_INCIDENCIA: { valor: EstadoIncidencia; texto: string; icono: string }[] = [
  { valor: 'ABIERTA', texto: 'Abierta', icono: '●' },
  { valor: 'EN_GESTION', texto: 'En gestión', icono: '◐' },
  { valor: 'RESUELTA', texto: 'Resuelta', icono: '✔' },
];

export const GRAVEDADES: { valor: GravedadIncidencia; texto: string; icono: string }[] = [
  { valor: 'ALTA', texto: 'Alta', icono: '▲▲▲' },
  { valor: 'MEDIA', texto: 'Media', icono: '▲▲' },
  { valor: 'BAJA', texto: 'Baja', icono: '▲' },
];

export const CATEGORIAS: Record<string, string> = {
  APERTURA_RETRASADA: 'Apertura retrasada',
  FALTA_MIEMBROS_MESA: 'Falta de miembros de la mesa',
  FALTA_PAPELETAS_SOBRES: 'Falta de papeletas o sobres',
  CABINA_ACCESIBILIDAD: 'Cabina o accesibilidad',
  PROPAGANDA_COACCION: 'Propaganda o coacción',
  ALTERCADO: 'Altercado',
  INTERVENTOR_IMPEDIDO: 'Interventor impedido',
  CENSO_IDENTIFICACION: 'Censo o identificación',
  RECLAMACION_PROTESTA: 'Reclamación o protesta',
  OTRA: 'Otra',
};

export const textoCategoria = (c: string): string => CATEGORIAS[c] ?? c;
export const textoEstadoIncidencia = (e: string): string => ESTADOS_INCIDENCIA.find((x) => x.valor === e)?.texto ?? e;
export const iconoEstadoIncidencia = (e: string): string => ESTADOS_INCIDENCIA.find((x) => x.valor === e)?.icono ?? '';
export const textoGravedad = (g: string): string => GRAVEDADES.find((x) => x.valor === g)?.texto ?? g;
export const iconoGravedad = (g: string): string => GRAVEDADES.find((x) => x.valor === g)?.icono ?? '';

export interface EntradaHistorial {
  estado: string;
  nota?: string | null;
  usuario?: string | null;
  nombre?: string | null;
  en: string;
}

/** Incidencia de `GET /coordinacion/incidencias`. */
export interface Incidencia {
  id: number;
  uuidCliente?: string | null;
  mesa: string;
  concejo?: string | null;
  zona?: string | null;
  categoria: string;
  gravedad: string;
  descripcion: string;
  estado: string;
  usuario?: string | null;
  nombre?: string | null;
  telefono?: string | null;
  historial?: EntradaHistorial[];
  /** Número de fotos adjuntas. */
  fotos?: number | null;
  recibidaEn?: string | null;
  actualizadaEn?: string | null;
}

/** Filtros; cadena vacía = sin filtro. `zona` es el id de la zona y `concejo` el código INE. */
export interface FiltrosIncidencias {
  estado: '' | EstadoIncidencia;
  gravedad: '' | GravedadIncidencia;
  zona: string;
  concejo: string;
  mesa: string;
}

export const FILTROS_INCIDENCIAS_VACIOS: FiltrosIncidencias = { estado: '', gravedad: '', zona: '', concejo: '', mesa: '' };

export function paramsIncidencias(f: FiltrosIncidencias): Record<string, string> {
  const p: Record<string, string> = {};
  for (const k of ['estado', 'gravedad', 'zona', 'concejo', 'mesa'] as const) {
    const v = f[k].trim();
    if (v) p[k] = v;
  }
  return p;
}

/** Abiertas (sin gestionar) de gravedad alta: el aviso destacado. */
export function altasAbiertas(lista: Incidencia[]): Incidencia[] {
  return lista.filter((i) => i.estado === 'ABIERTA' && i.gravedad === 'ALTA');
}

export function numFotos(i: Pick<Incidencia, 'fotos'>): number {
  return typeof i.fotos === 'number' && i.fotos > 0 ? i.fotos : 0;
}

/** Última nota de coordinación del historial (la más reciente con texto). */
export function ultimaNota(i: Pick<Incidencia, 'historial'>): string | null {
  const h = [...(i.historial ?? [])].reverse().find((e) => e.nota?.trim());
  return h?.nota?.trim() ?? null;
}

/** Estados a los que se puede pasar desde el actual (todos los demás; se puede reabrir). */
export function estadosDestino(actual: string): { valor: EstadoIncidencia; texto: string }[] {
  return ESTADOS_INCIDENCIA.filter((e) => e.valor !== actual);
}

export const MAX_NOTA = 500;

/** ¿Se puede enviar el cambio? Estado válido y nota de como mucho 500 caracteres. */
export function validarCambio(estado: string, nota: string): string | null {
  if (!ESTADOS_INCIDENCIA.some((e) => e.valor === estado)) return 'Elige un estado.';
  if (nota.length > MAX_NOTA) return `La nota admite como mucho ${MAX_NOTA} caracteres.`;
  return null;
}
