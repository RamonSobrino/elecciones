import { Candidatura, Mesa } from '../modelo';
import { construirEnvio, entero, fijadoPorCoordinacion, formularioVacio, precargar, validar } from './edicion';

const cands: Candidatura[] = [
  { siglas: 'PSOE', nombre: 'PSOE', orden: 1 },
  { siglas: 'PP', nombre: 'PP', orden: 2 },
];

function mesa(extra: Partial<Mesa> = {}): Mesa {
  return { codigo: '33-001-01-001-A', colegio: 'Colegio', censo: 500, p12: null, p14: 120, p16: null, p18: null, escrutinio: null, ...extra };
}

describe('entero', () => {
  it('acepta dígitos y rechaza vacío, decimales y negativos', () => {
    expect(entero(' 42 ')).toBe(42);
    expect(entero('0')).toBe(0);
    for (const t of ['', '  ', '-1', '1.5', '1,5', 'abc', '1e3', null, undefined]) expect(entero(t as string)).toBeNull();
  });
});

describe('validar participación', () => {
  it('solo necesita votantes <= censo', () => {
    const f = { ...formularioVacio([]), votantes: '100' };
    expect(validar('PARTICIPACION_12', 500, f, []).errores).toEqual([]);
  });
  it('rechaza vacío y votantes mayores que el censo', () => {
    const v = validar('PARTICIPACION_12', 500, formularioVacio([]), []);
    expect(v.campos['votantes']).toBeDefined();
    const w = validar('PARTICIPACION_12', 500, { ...formularioVacio([]), votantes: '501' }, []);
    expect(w.errores[0]).toContain('superan el censo');
  });
});

describe('validar escrutinio', () => {
  const ok = { votantes: '100', blancos: '2', nulos: '3', votos: { PSOE: '60', PP: '35' } };
  it('acepta una suma que cuadra', () => {
    const v = validar('ESCRUTINIO', 500, ok, cands);
    expect(v.errores).toEqual([]);
    expect(v.emitidos).toBe(100);
  });
  it('detecta que la suma no cuadra', () => {
    const v = validar('ESCRUTINIO', 500, { ...ok, votos: { PSOE: '61', PP: '35' } }, cands);
    expect(v.emitidos).toBe(101);
    expect(v.errores[0]).toContain('Las sumas no cuadran');
  });
  it('exige todos los campos, incluidas las candidaturas (0 si no hay)', () => {
    const v = validar('ESCRUTINIO', 500, { ...ok, blancos: '', votos: { PSOE: '60', PP: '' } }, cands);
    expect(v.campos['blancos']).toBeDefined();
    expect(v.campos['v:PP']).toBeDefined();
    expect(v.emitidos).toBeNull();
  });
  it('rechaza votantes por encima del censo', () => {
    const v = validar('ESCRUTINIO_MUNICIPAL', 90, ok, cands);
    expect(v.campos['votantes']).toContain('censo');
  });
});

describe('precargar y fijados', () => {
  it('precarga la participación y el escrutinio actuales', () => {
    expect(precargar(mesa(), 'PARTICIPACION_14', cands).votantes).toBe('120');
    expect(precargar(mesa(), 'PARTICIPACION_12', cands).votantes).toBe('');
    const m = mesa({ escrutinioMunicipal: { votantes: 10, blancos: 1, nulos: 0, votos: { PSOE: 9 } } });
    const f = precargar(m, 'ESCRUTINIO_MUNICIPAL', cands);
    expect(f).toEqual({ votantes: '10', blancos: '1', nulos: '0', votos: { PSOE: '9', PP: '0' } });
    expect(precargar(m, 'ESCRUTINIO', cands).votos).toEqual({ PSOE: '', PP: '' });
  });
  it('detecta los datos fijados por coordinación (lista nueva o bandera del escrutinio)', () => {
    const m = mesa({ fijadosPorCoordinacion: ['PARTICIPACION_14'], escrutinio: { votantes: 1, blancos: 0, nulos: 0, votos: {}, porCoordinacion: true } });
    expect(fijadoPorCoordinacion(m, 'PARTICIPACION_14')).toBe(true);
    expect(fijadoPorCoordinacion(m, 'ESCRUTINIO')).toBe(true);
    expect(fijadoPorCoordinacion(m, 'ESCRUTINIO_MUNICIPAL')).toBe(false);
    expect(fijadoPorCoordinacion(mesa(), 'PARTICIPACION_14')).toBe(false);
  });
});

describe('construirEnvio', () => {
  const ahora = new Date('2026-05-24T19:00:00Z');
  it('participación: solo votantes', () => {
    const e = construirEnvio('M1', 'PARTICIPACION_16', { ...formularioVacio([]), votantes: '77' }, [], '  ', 'u-1', ahora);
    expect(e).toEqual({ uuidCliente: 'u-1', mesa: 'M1', tipo: 'PARTICIPACION_16', votantes: 77, creadoEnMovil: '2026-05-24T19:00:00.000Z' });
  });
  it('escrutinio: blancos, nulos, candidaturas y motivo', () => {
    const f = { votantes: '100', blancos: '2', nulos: '3', votos: { PSOE: '60', PP: '35' } };
    const e = construirEnvio('M1', 'ESCRUTINIO', f, cands, ' por teléfono ', 'u-2', ahora);
    expect(e.votosBlancos).toBe(2);
    expect(e.votosNulos).toBe(3);
    expect(e.votosCandidaturas).toEqual({ PSOE: 60, PP: 35 });
    expect(e.observaciones).toBe('por teléfono');
  });
});
