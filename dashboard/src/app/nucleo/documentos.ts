import { PerfilUsuario, TEXTO_PERFIL } from './usuarios';

export type TipoDocumento = 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL' | 'CONSTITUCION' | 'INCIDENCIA' | 'OTRO';

export const TIPOS_DOCUMENTO: { valor: TipoDocumento; texto: string }[] = [
  { valor: 'ESCRUTINIO', texto: 'Acta de escrutinio autonómico' },
  { valor: 'ESCRUTINIO_MUNICIPAL', texto: 'Acta de escrutinio municipal' },
  { valor: 'CONSTITUCION', texto: 'Acta de constitución' },
  { valor: 'INCIDENCIA', texto: 'Foto de incidencia' },
  { valor: 'OTRO', texto: 'Otro documento' },
];

export function textoTipoDocumento(tipo: string): string {
  return TIPOS_DOCUMENTO.find((t) => t.valor === tipo)?.texto ?? tipo;
}

/** Elemento de `GET /coordinacion/documentos`. */
export interface Documento {
  id: number;
  mesa: string;
  concejo?: string | null;
  zona?: string | null;
  tipo: string;
  usuario: string;
  nombre?: string | null;
  perfil?: PerfilUsuario | string | null;
  bytes: number;
  contentType: string;
  descripcion?: string | null;
  /** uuid de la incidencia (solo en tipo INCIDENCIA). */
  incidencia?: string | null;
  recibidaEn: string;
}

export interface PaginaDocumentos {
  total: number;
  elementos: Documento[];
}

/** Filtros de la cuadrícula; cadena vacía = sin filtro. `zona` es el id de la zona y `concejo` el código INE. */
export interface FiltrosDocumentos {
  zona: string;
  concejo: string;
  mesa: string;
  tipo: '' | TipoDocumento;
  usuario: string;
}

export const FILTROS_DOCUMENTOS_VACIOS: FiltrosDocumentos = { zona: '', concejo: '', mesa: '', tipo: '', usuario: '' };
export const TAM_DOCUMENTOS = 24;

/** Parámetros de la consulta: no se mandan los filtros vacíos; `pagina` empieza en 0. */
export function paramsDocumentos(f: FiltrosDocumentos, pagina: number, tamano = TAM_DOCUMENTOS): Record<string, string> {
  const p: Record<string, string> = { pagina: String(pagina), tamano: String(tamano) };
  for (const k of ['zona', 'concejo', 'mesa', 'tipo', 'usuario'] as const) {
    const v = f[k].trim();
    if (v) p[k] = v;
  }
  return p;
}

/** «Ana López · Interventor». */
export function autorDocumento(d: Pick<Documento, 'nombre' | 'perfil' | 'usuario'>): string {
  const perfil = d.perfil ? (TEXTO_PERFIL[d.perfil as PerfilUsuario] ?? d.perfil) : '';
  return [d.nombre || d.usuario, perfil].filter(Boolean).join(' · ');
}

/** Texto alternativo y pie de una miniatura. */
export function descripcionDocumento(d: Documento): string {
  const base = `${textoTipoDocumento(d.tipo)} de la mesa ${d.mesa}`;
  return d.descripcion ? `${base}: ${d.descripcion}` : base;
}
