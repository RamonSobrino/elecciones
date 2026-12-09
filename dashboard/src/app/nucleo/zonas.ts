export interface ConcejoDeZona {
  id: number;
  ine: string;
  nombre: string;
}

export interface CoordinadorZona {
  id: number;
  usuario: string;
  nombre: string;
}

/** Zona de `GET /coordinacion/zonas`. */
export interface Zona {
  id: number;
  codigo: string;
  nombre: string;
  orden: number;
  concejos: ConcejoDeZona[];
  coordinadores: CoordinadorZona[];
  mesas: number;
}

/** Concejo sin zona (de `GET /coordinacion/concejos`). */
export interface ConcejoSinZona {
  id: number;
  ine: string;
  nombre: string;
}

/** Concejos de la lista que no tienen zona, por nombre. */
export function sinZona(concejos: { id?: number; ine: string; nombre: string; zonaId?: number | null }[]): ConcejoSinZona[] {
  return concejos
    .filter((c) => typeof c.id === 'number' && (c.zonaId === null || c.zonaId === undefined))
    .map((c) => ({ id: c.id as number, ine: c.ine, nombre: c.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

/** Una zona solo se puede borrar si no tiene concejos. */
export const puedeBorrarse = (z: Pick<Zona, 'concejos'>): boolean => z.concejos.length === 0;

export function ordenarZonas(zonas: Zona[]): Zona[] {
  return [...zonas].sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Todos los concejos con la zona en la que están, para el selector de mover. */
export function concejosConZona(zonas: Zona[]): (ConcejoDeZona & { zonaId: number; zona: string })[] {
  return zonas
    .flatMap((z) => z.concejos.map((c) => ({ ...c, zonaId: z.id, zona: z.nombre })))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
}

export function validarNuevaZona(codigo: string, nombre: string, existentes: Zona[]): string | null {
  const c = codigo.trim();
  const n = nombre.trim();
  if (!c || !n) return 'Indica el código y el nombre de la zona.';
  if (c.length > 30) return 'El código admite como mucho 30 caracteres.';
  if (n.length > 100) return 'El nombre admite como mucho 100 caracteres.';
  if (existentes.some((z) => z.codigo.toLowerCase() === c.toLowerCase())) return 'Ya existe una zona con ese código.';
  if (existentes.some((z) => z.nombre.toLowerCase() === n.toLowerCase())) return 'Ya existe una zona con ese nombre.';
  return null;
}

/** Resumen de coordinadores: «Ana, Luis» o «Sin coordinador». */
export function textoCoordinadores(z: Pick<Zona, 'coordinadores'>): string {
  return z.coordinadores.length ? z.coordinadores.map((c) => c.nombre || c.usuario).join(', ') : 'Sin coordinador';
}
