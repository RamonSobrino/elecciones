import {
  FILTROS_INCIDENCIAS_VACIOS,
  Incidencia,
  altasAbiertas,
  estadosDestino,
  numFotos,
  paramsIncidencias,
  textoCategoria,
  ultimaNota,
  validarCambio,
} from './incidencias';

const inc = (id: number, estado: string, gravedad: string, extra: Partial<Incidencia> = {}): Incidencia => ({
  id, mesa: 'M', categoria: 'OTRA', gravedad, descripcion: 'd', estado, ...extra,
});

describe('incidencias', () => {
  it('el aviso cuenta solo las abiertas de gravedad alta', () => {
    const l = [inc(1, 'ABIERTA', 'ALTA'), inc(2, 'EN_GESTION', 'ALTA'), inc(3, 'ABIERTA', 'MEDIA'), inc(4, 'ABIERTA', 'ALTA')];
    expect(altasAbiertas(l).map((i) => i.id)).toEqual([1, 4]);
  });

  it('no manda filtros vacíos', () => {
    expect(paramsIncidencias(FILTROS_INCIDENCIAS_VACIOS)).toEqual({});
    expect(paramsIncidencias({ ...FILTROS_INCIDENCIAS_VACIOS, estado: 'ABIERTA', zona: '3', concejo: ' 33044 ' })).toEqual({ estado: 'ABIERTA', zona: '3', concejo: '33044' });
  });

  it('se puede pasar a cualquier otro estado (también reabrir)', () => {
    expect(estadosDestino('RESUELTA').map((e) => e.valor)).toEqual(['ABIERTA', 'EN_GESTION']);
    expect(estadosDestino('ABIERTA').map((e) => e.valor)).toEqual(['EN_GESTION', 'RESUELTA']);
  });

  it('valida estado y largo de la nota', () => {
    expect(validarCambio('RESUELTA', 'ok')).toBeNull();
    expect(validarCambio('XXX', '')).toContain('estado');
    expect(validarCambio('RESUELTA', 'x'.repeat(501))).toContain('500');
  });

  it('textos, fotos y última nota', () => {
    expect(textoCategoria('ALTERCADO')).toBe('Altercado');
    expect(textoCategoria('NUEVA')).toBe('NUEVA');
    expect(numFotos({ fotos: 3 })).toBe(3);
    expect(numFotos({})).toBe(0);
    expect(ultimaNota({ historial: [{ estado: 'ABIERTA', en: '1' }, { estado: 'EN_GESTION', nota: ' voy ', en: '2' }, { estado: 'RESUELTA', nota: '', en: '3' }] })).toBe('voy');
    expect(ultimaNota({})).toBeNull();
  });
});
