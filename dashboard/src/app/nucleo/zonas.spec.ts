import { Zona, concejosConZona, sinZona, ordenarZonas, puedeBorrarse, textoCoordinadores, validarNuevaZona } from './zonas';

const zona = (id: number, extra: Partial<Zona> = {}): Zona => ({ id, codigo: `JEZ-${id}`, nombre: `Zona ${id}`, orden: id, concejos: [], coordinadores: [], mesas: 0, ...extra });

describe('zonas', () => {
  it('solo se borran las vacías', () => {
    expect(puedeBorrarse(zona(1))).toBe(true);
    expect(puedeBorrarse(zona(1, { concejos: [{ id: 1, ine: '33001', nombre: 'Allande' }] }))).toBe(false);
  });

  it('ordena por orden y nombre', () => {
    expect(ordenarZonas([zona(3), zona(1, { orden: 5 }), zona(2)]).map((z) => z.id)).toEqual([2, 3, 1]);
  });

  it('lista los concejos con su zona, por nombre', () => {
    const l = concejosConZona([zona(1, { concejos: [{ id: 9, ine: 'b', nombre: 'Lena' }] }), zona(2, { concejos: [{ id: 8, ine: 'a', nombre: 'Aller' }] })]);
    expect(l.map((c) => `${c.nombre}:${c.zonaId}`)).toEqual(['Aller:2', 'Lena:1']);
  });

  it('valida la zona nueva', () => {
    const ex = [zona(1)];
    expect(validarNuevaZona('', 'x', ex)).toContain('código');
    expect(validarNuevaZona('JEZ-1', 'Otra', ex)).toContain('código');
    expect(validarNuevaZona('JEZ-19', 'zona 1', ex)).toContain('nombre');
    expect(validarNuevaZona('JEZ-19', 'Nueva', ex)).toBeNull();
  });

  it('texto de coordinadores', () => {
    expect(textoCoordinadores({ coordinadores: [] })).toBe('Sin coordinador');
    expect(textoCoordinadores({ coordinadores: [{ id: 1, usuario: 'zg', nombre: 'Ana' }, { id: 2, usuario: 'zo', nombre: '' }] })).toBe('Ana, zo');
  });

  it('detecta los concejos sin zona', () => {
    const l = sinZona([
      { id: 2, ine: 'b', nombre: 'Lena', zonaId: null },
      { id: 1, ine: 'a', nombre: 'Aller', zonaId: undefined },
      { id: 3, ine: 'c', nombre: 'Gijón', zonaId: 8 },
      { ine: 'd', nombre: 'Sin id' },
    ]);
    expect(l.map((c) => c.id)).toEqual([1, 2]);
  });
});
