import { describe, expect, it, vi } from 'vitest';
import {
  CLAVE_ULTIMO_BUENO,
  SelectorServidor,
  etiquetaServidor,
  parsearUrls,
} from './selector-servidor';

const A = 'https://interventores.ramon-lab-ai.com/api';
const B = 'http://192.168.1.129:8099/api';

function almacen(ini: Record<string, string> = {}) {
  const d = { ...ini };
  return {
    d,
    getItem: (k: string) => d[k] ?? null,
    setItem: (k: string, v: string) => void (d[k] = v),
  };
}

describe('parsearUrls', () => {
  it('una sola URL', () => expect(parsearUrls('http://x:8099/')).toEqual(['http://x:8099/api']));
  it('lista con espacios, barras finales y duplicados', () => {
    expect(parsearUrls(' https://a.com/ , http://192.168.1.129:8099,https://a.com ')).toEqual([
      'https://a.com/api',
      'http://192.168.1.129:8099/api',
    ]);
  });
  it('sufijo vacío e ignora vacíos', () =>
    expect(parsearUrls('http://h:8080,,', '')).toEqual(['http://h:8080']));
});

describe('etiquetaServidor', () => {
  it('host público y red local', () => {
    expect(etiquetaServidor(A)).toBe('interventores.ramon-lab-ai.com');
    expect(etiquetaServidor(B)).toBe('red local');
  });
});

describe('SelectorServidor', () => {
  it('usa la primera que responde, en orden', async () => {
    const sondeo = vi.fn(async () => true);
    const s = new SelectorServidor([A, B], sondeo, almacen());
    expect(await s.elegir()).toBe(A);
    expect(sondeo).toHaveBeenCalledTimes(1);
  });

  it('cae a la siguiente si la primera no responde, y la recuerda', async () => {
    const alm = almacen();
    const s = new SelectorServidor([A, B], async (u) => u === B, alm);
    expect(await s.elegir()).toBe(B);
    expect(s.base()).toBe(B);
    expect(alm.d[CLAVE_ULTIMO_BUENO]).toBe(B);
  });

  it('prueba primero el último bueno', async () => {
    const llamadas: string[] = [];
    const s = new SelectorServidor(
      [A, B],
      async (u) => (llamadas.push(u), true),
      almacen({ [CLAVE_ULTIMO_BUENO]: B }),
    );
    expect(s.base()).toBe(B);
    await s.elegir();
    expect(llamadas).toEqual([B]);
  });

  it('ignora un último bueno que ya no está en la lista', () => {
    const s = new SelectorServidor(
      [A, B],
      async () => true,
      almacen({ [CLAVE_ULTIMO_BUENO]: 'http://otro/api' }),
    );
    expect(s.base()).toBe(A);
  });

  it('si ninguna responde conserva la actual', async () => {
    const s = new SelectorServidor([A, B], async () => false, almacen());
    expect(await s.elegir()).toBe(A);
  });

  it('cambia ante un error de red y avisa', async () => {
    let arriba = A;
    const s = new SelectorServidor([A, B], async (u) => u === arriba, almacen());
    const cambios: string[] = [];
    s.alCambiar = (b) => cambios.push(b);
    arriba = B;
    expect(await s.alFallarRed(A)).toBe(B);
    expect(cambios).toEqual([B]);
  });

  it('no sondea si otra llamada ya cambió de servidor', async () => {
    const sondeo = vi.fn(async (u: string) => u === B);
    const s = new SelectorServidor([A, B], sondeo, almacen());
    await s.alFallarRed(A);
    sondeo.mockClear();
    expect(await s.alFallarRed(A)).toBe(B);
    expect(sondeo).not.toHaveBeenCalled();
  });

  it('con una sola URL no sondea', async () => {
    const sondeo = vi.fn(async () => false);
    const s = new SelectorServidor([A], sondeo);
    expect(await s.elegir()).toBe(A);
    expect(sondeo).not.toHaveBeenCalled();
  });
});
