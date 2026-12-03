/**
 * UUID v4. `crypto.randomUUID` solo existe en contextos seguros (https o localhost); al abrir la web
 * por http con una IP de red local no está, así que se genera con `crypto.getRandomValues`, que sí está.
 */
export function nuevoUuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(new ArrayBuffer(16));
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
