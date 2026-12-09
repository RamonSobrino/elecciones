import { TestBed } from '@angular/core/testing';
import { Sesion, textoAmbito } from './sesion';

describe('Sesion', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => TestBed.inject(Sesion).cerrar());

  it('guarda perfil y zonas del login', () => {
    const s = TestBed.inject(Sesion);
    s.iniciar('t', 'Ana', 'COORDINADOR_ZONA', [{ id: 1, nombre: 'Gijón' }, { id: 2, nombre: 'Oviedo' }]);
    expect(s.perfil()).toBe('COORDINADOR_ZONA');
    expect(s.esCentral()).toBe(false);
    expect(s.zonas().map((z) => z.nombre)).toEqual(['Gijón', 'Oviedo']);
    expect(s.ambito()).toBe('Coordinación de zona: Gijón, Oviedo');
    expect(JSON.parse(sessionStorage.getItem('dashboard.sesion')!).perfil).toBe('COORDINADOR_ZONA');
  });

  it('sin perfil (servidor antiguo) es coordinación central', () => {
    const s = TestBed.inject(Sesion);
    s.iniciar('t', 'Coordinación');
    expect(s.esCentral()).toBe(true);
    expect(s.zonas()).toEqual([]);
    expect(s.ambito()).toBe('Coordinación central');
  });

  it('textoAmbito sin zonas', () => {
    expect(textoAmbito('COORDINADOR_ZONA', [])).toBe('Coordinación de zona');
    expect(textoAmbito('COORDINACION', undefined)).toBe('Coordinación central');
  });
});
