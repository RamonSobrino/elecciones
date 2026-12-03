/** Colores oficiales de las candidaturas conocidas. */
const COLORES: Record<string, string> = {
  PSOE: '#E30613',
  PP: '#1D84CE',
  VOX: '#63BE21',
  'IU-CXA': '#A3001F',
  FORO: '#00387B',
  PODEMOS: '#6B2E68',
};

/** Paleta de respaldo para siglas desconocidas (distinta de los colores anteriores). */
const RESPALDO = ['#E08A00', '#00897B', '#8E6CCB', '#C2185B', '#5D6D7E', '#B8A100', '#2E7D32', '#0097A7'];

function clave(siglas: string): string {
  return siglas.toUpperCase().replace(/\s+/g, '');
}

export function colorCandidatura(siglas: string): string {
  const k = clave(siglas);
  if (COLORES[k]) return COLORES[k];
  let hash = 0;
  for (const c of k) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return RESPALDO[hash % RESPALDO.length];
}

export const COLOR_SIN_ASIGNAR = '#B8BEC6';
