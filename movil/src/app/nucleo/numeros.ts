/** Texto de un campo numérico -> null si está vacío, NaN si no es un entero, o el número. */
export function parseEntero(texto: string): number | null {
  const t = texto.trim();
  if (t === '') return null;
  return /^-?\d+$/.test(t) ? Number(t) : NaN;
}
