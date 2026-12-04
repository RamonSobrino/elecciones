import { PerfilUsuario, TEXTO_PERFIL } from './usuarios';

export type TipoActa = 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL';

export const TIPOS_ACTA: { valor: TipoActa; texto: string; corto: string }[] = [
  { valor: 'ESCRUTINIO', texto: 'Escrutinio autonómico', corto: 'autonómico' },
  { valor: 'ESCRUTINIO_MUNICIPAL', texto: 'Escrutinio municipal', corto: 'municipal' },
];

/** Foto de acta tal cual la devuelve `GET /coordinacion/actas?mesa=`. */
export interface Acta {
  id: number;
  mesa: string;
  tipo: string;
  usuario: string;
  nombre: string;
  perfil: PerfilUsuario;
  bytes: number;
  contentType: string;
  creadaEnMovil?: string | null;
  recibidaEn: string;
}

export interface GrupoActas {
  tipo: TipoActa;
  texto: string;
  actas: Acta[];
}

/** Número de fotos de un tipo en una mesa (0 si el servidor no manda `actas`). */
export function numActas(actas: Record<string, number> | null | undefined, tipo: TipoActa): number {
  const n = actas?.[tipo];
  return typeof n === 'number' && n > 0 ? n : 0;
}

export function totalActas(actas: Record<string, number> | null | undefined): number {
  return TIPOS_ACTA.reduce((s, t) => s + numActas(actas, t.valor), 0);
}

/** Texto accesible del indicador: «2 fotos del acta del escrutinio municipal». */
export function textoIndicador(n: number, tipo: TipoActa): string {
  const corto = TIPOS_ACTA.find((t) => t.valor === tipo)?.corto ?? '';
  return `${n} ${n === 1 ? 'foto' : 'fotos'} del acta del escrutinio ${corto}`;
}

/** Agrupa por tipo (autonómico primero, luego municipal), cada grupo por hora de recepción; omite los grupos vacíos. */
export function agruparActas(actas: Acta[]): GrupoActas[] {
  const grupos: GrupoActas[] = [];
  for (const t of TIPOS_ACTA) {
    const delTipo = actas
      .filter((a) => a.tipo === t.valor)
      .sort((a, b) => a.recibidaEn.localeCompare(b.recibidaEn) || a.id - b.id);
    if (delTipo.length) grupos.push({ tipo: t.valor, texto: t.texto, actas: delTipo });
  }
  return grupos;
}

/** Orden plano de navegación con las flechas: el de la pantalla (grupo a grupo). */
export function ordenPlano(grupos: GrupoActas[]): Acta[] {
  return grupos.flatMap((g) => g.actas);
}

/** Nombre del fichero descargado: `<mesa>-<tipo>-<n>.jpg` (n desde 1 dentro del tipo; extensión según el contenido). */
export function nombreFichero(mesa: string, tipo: string, n: number, contentType = 'image/jpeg'): string {
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  return `${mesa}-${tipo.toLowerCase()}-${n}.${ext}`;
}

/** «Ana López · Interventor». */
export function quienSubio(a: Pick<Acta, 'nombre' | 'perfil' | 'usuario'>): string {
  const perfil = TEXTO_PERFIL[a.perfil] ?? a.perfil;
  return `${a.nombre || a.usuario} · ${perfil}`;
}

export function formatoTamano(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function formatoHora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('es-ES', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 6;
export function limitarZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}
