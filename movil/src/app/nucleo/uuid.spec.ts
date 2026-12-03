import { afterEach, describe, expect, it, vi } from 'vitest';
import { nuevoUuid } from './uuid';

const FORMATO = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('nuevoUuid', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('usa crypto.randomUUID si existe', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '11111111-2222-4333-8444-555555555555', getRandomValues: () => { throw new Error('no'); } });
    expect(nuevoUuid()).toBe('11111111-2222-4333-8444-555555555555');
  });

  it('sin randomUUID (contexto no seguro) genera un UUID v4 válido y distinto cada vez', () => {
    const real = globalThis.crypto;
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array<ArrayBuffer>) => real.getRandomValues(a) });
    const ids = new Set(Array.from({ length: 200 }, () => nuevoUuid()));
    expect(ids.size).toBe(200);
    ids.forEach((id) => expect(id).toMatch(FORMATO));
  });
});
