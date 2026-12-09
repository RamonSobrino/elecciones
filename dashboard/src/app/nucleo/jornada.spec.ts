import { Asturias, Circunscripcion, ConcejoApi, Mesa, Panel } from '../modelo';
import { estaPendiente } from './calculos';
import {
  MesaCobertura,
  claseDiferencia,
  constitucionDeMesas,
  estadoCobertura,
  estadoConstitucion,
  filasComparativa,
  filasJornada,
  ordenarCobertura,
  resumenDiferencia,
  resumenIncidencias,
  textoDiferencia,
  totalesCobertura,
  totalesConstitucion,
  ultimaComparativa,
} from './jornada';

const mesa = (codigo: string, extra: Partial<Mesa> = {}): Mesa => ({ codigo, colegio: 'C', censo: 100, p14: null, p18: null, escrutinio: null, ...extra });

const base = {
  censo: 0, mesas14: 0, censo14: 0, votantes14: 0, mesas18: 0, censo18: 0, votantes18: 0,
  mesasEscrutadas: 0, censoEscrutado: 0, votantes: 0, blancos: 0, nulos: 0, votos: {},
};
const concejo = (nombre: string, mesas: Mesa[], extra: Partial<ConcejoApi> = {}): ConcejoApi => ({ ...base, nombre, ine: nombre, mesas, ...extra });
const panel = (extra: Partial<Panel> = {}, concejos: ConcejoApi[] = []): Panel => ({
  version: 1, generadoEn: '', candidaturas: [],
  asturias: { ...base, mesas: 0, escanos: {} } as Asturias,
  circunscripciones: [{ ...base, mesas: 0, nombre: 'Central', escanosEnJuego: 34, barrera: 3, reparto: {} as never, concejos } as Circunscripcion],
  ...extra,
});

describe('constitución', () => {
  it('acepta los nombres de campo habituales y deduce sin dato', () => {
    expect(totalesConstitucion({ constituidas: 8, noConstituidas: 1 }, 12)).toEqual({ constituidas: 8, noConstituidas: 1, sinDato: 3 });
    expect(totalesConstitucion({ constituida: 2, noConstituida: 0, sinDato: 5 })).toEqual({ constituidas: 2, noConstituidas: 0, sinDato: 5 });
    expect(totalesConstitucion(null)).toEqual({ constituidas: 0, noConstituidas: 0, sinDato: 0 });
  });

  it('cuenta las mesas de un concejo y trata lo desconocido como sin dato', () => {
    const ms = [mesa('a', { constitucion: 'CONSTITUIDA' }), mesa('b', { constitucion: 'NO_CONSTITUIDA' }), mesa('c'), mesa('d', { constitucion: 'SIN_DATO' })];
    expect(constitucionDeMesas(ms)).toEqual({ constituidas: 1, noConstituidas: 1, sinDato: 2 });
    expect(estadoConstitucion(mesa('x'))).toBe('SIN_DATO');
  });

  it('CONSTITUCION está pendiente si no hay dato', () => {
    expect(estaPendiente(mesa('a'), 'CONSTITUCION')).toBe(true);
    expect(estaPendiente(mesa('a', { constitucion: 'SIN_DATO' }), 'CONSTITUCION')).toBe(true);
    expect(estaPendiente(mesa('a', { constitucion: 'CONSTITUIDA' }), 'CONSTITUCION')).toBe(false);
    expect(estaPendiente(mesa('a', { constitucion: 'NO_CONSTITUIDA' }), 'CONSTITUCION')).toBe(false);
  });
});

describe('cobertura', () => {
  it('totales tolerantes y estado válido', () => {
    expect(totalesCobertura(undefined)).toEqual({ verde: 0, ambar: 0, rojo: 0 });
    expect(totalesCobertura({ verde: 5, ambar: 2, rojo: 1 })).toEqual({ verde: 5, ambar: 2, rojo: 1 });
    expect(estadoCobertura('ROJO')).toBe('ROJO');
    expect(estadoCobertura('otro')).toBeNull();
    expect(estadoCobertura(undefined)).toBeNull();
  });

  it('ordena rojas primero y luego por concejo y mesa', () => {
    const l: MesaCobertura[] = [
      { codigo: 'b', concejo: 'Aller', estado: 'AMBAR' },
      { mesa: 'z', concejo: 'Oviedo', estado: 'ROJO' },
      { codigo: 'a', concejo: 'Aller', estado: 'ROJO' },
      { codigo: 'a', concejo: 'Aller', estado: 'AMBAR' },
    ];
    expect(ordenarCobertura(l).map((m) => `${m.estado}-${m.codigo ?? m.mesa}`)).toEqual(['ROJO-a', 'ROJO-z', 'AMBAR-a', 'AMBAR-b']);
  });
});

describe('incidencias del panel', () => {
  it('lee el formato porEstado/porGravedad', () => {
    expect(resumenIncidencias({ porEstado: { ABIERTA: 3, EN_GESTION: 2, RESUELTA: 7 }, porGravedad: { ALTA: 1, MEDIA: 4, BAJA: 7 } })).toEqual({
      abiertas: 3, enGestion: 2, sinResolver: 5, resueltas: 7, alta: 1, media: 4, baja: 7,
    });
  });
  it('lee el JSON real del servidor: `abiertas` de arriba es sin resolver y el desglose sale de porEstado', () => {
    const r = resumenIncidencias({
      total: 12, abiertas: 5, abiertasAltas: 1,
      porEstado: { ABIERTA: 3, EN_GESTION: 2, RESUELTA: 7 },
      porGravedad: { BAJA: 7, MEDIA: 4, ALTA: 1 },
      abiertasPorGravedad: { BAJA: 2, MEDIA: 2, ALTA: 1 },
    });
    expect(r).toMatchObject({ abiertas: 3, enGestion: 2, sinResolver: 5, resueltas: 7, alta: 1 });
  });
  it('lee campos planos y tolera su ausencia', () => {
    expect(resumenIncidencias({ abiertas: 1, enGestion: 2, resueltas: 3 })).toMatchObject({ abiertas: 1, enGestion: 2, resueltas: 3, alta: 0 });
    expect(resumenIncidencias(undefined)).toEqual({ abiertas: 0, enGestion: 0, sinResolver: 0, resueltas: 0, alta: 0, media: 0, baja: 0 });
  });
});

describe('participación frente a 2023', () => {
  const comp = { eleccion: 'Autonómicas 2023', horas: [
    { hora: '14', actual: 40.5, referencia: 39.3, diferencia: 1.2, mesasInformadas: 900 },
    { hora: '18', actual: 55, referencia: 58, diferencia: -3, mesasInformadas: 100 },
  ] };

  it('siempre devuelve 12, 14, 16, 18 y final; 12 y 16 sin referencia', () => {
    const f = filasComparativa(comp);
    expect(f.map((x) => x.hora)).toEqual(['12', '14', '16', '18', 'FINAL']);
    expect(f.find((x) => x.hora === '12')?.sinReferencia).toBe(true);
    expect(f.find((x) => x.hora === '16')?.sinReferencia).toBe(true);
    expect(f.find((x) => x.hora === '14')).toMatchObject({ actual: 40.5, referencia: 39.3, diferencia: 1.2, sinReferencia: false, texto: '14 h' });
    expect(f.find((x) => x.hora === 'FINAL')?.texto).toBe('Final');
  });

  it('sin comparativa (servidor antiguo) no rompe', () => {
    expect(filasComparativa(undefined).every((x) => x.sinReferencia && x.diferencia === null)).toBe(true);
    expect(ultimaComparativa(null)).toBeNull();
    expect(resumenDiferencia(undefined)).toBeNull();
  });

  it('calcula la diferencia si el servidor no la manda', () => {
    const f = filasComparativa({ eleccion: 'X', horas: [{ hora: '14', actual: 30, referencia: 28.5, diferencia: null, mesasInformadas: 1 }] });
    expect(f.find((x) => x.hora === '14')?.diferencia).toBeCloseTo(1.5);
  });

  it('la última diferencia es la de la hora más tardía con dato', () => {
    expect(ultimaComparativa(comp)?.hora).toBe('18');
    expect(resumenDiferencia(comp)).toBe('18 h: −3,0 pts frente a Autonómicas 2023');
  });

  it('formatea la diferencia en puntos con signo', () => {
    expect(textoDiferencia(1.24)).toBe('+1,2 pts');
    expect(textoDiferencia(-0.8)).toBe('−0,8 pts');
    expect(textoDiferencia(0.01)).toBe('0,0 pts');
    expect(textoDiferencia(null)).toBeNull();
    expect(claseDiferencia(2)).toBe('sube');
    expect(claseDiferencia(-2)).toBe('baja');
    expect(claseDiferencia(0.02)).toBe('igual');
    expect(claseDiferencia(null)).toBe('nula');
  });
});

describe('tabla de la jornada', () => {
  const concejos = [
    concejo('Oviedo', [mesa('a', { constitucion: 'CONSTITUIDA' }), mesa('b')], { cobertura: { verde: 1, ambar: 0, rojo: 1 }, incidencias: { porEstado: { ABIERTA: 1, EN_GESTION: 1, RESUELTA: 4 } } }),
    concejo('Aller', [mesa('c', { constitucion: 'NO_CONSTITUIDA' })], { constitucion: { constituidas: 0, noConstituidas: 1, sinDato: 0 } }),
  ];

  it('el coordinador de zona ve una fila por concejo, ordenada por nombre', () => {
    const t = filasJornada(panel({}, concejos), false);
    expect(t.titulo).toBe('Concejo');
    expect(t.filas.map((f) => f.nombre)).toEqual(['Aller', 'Oviedo']);
    const oviedo = t.filas[1];
    expect(oviedo.mesas).toBe(2);
    expect(oviedo.constitucion).toEqual({ constituidas: 1, noConstituidas: 0, sinDato: 1 });
    expect(oviedo.cobertura).toEqual({ verde: 1, ambar: 0, rojo: 1 });
    expect(oviedo.incidenciasAbiertas).toBe(2);
  });

  it('central con zonas en el panel: una fila por zona', () => {
    const p = panel({ zonas: [{ id: 1, nombre: 'Oviedo', mesas: 400, cobertura: { verde: 300, ambar: 50, rojo: 50 } }] }, concejos);
    const t = filasJornada(p, true);
    expect(t.titulo).toBe('Zona');
    expect(t.filas).toHaveLength(1);
    expect(t.filas[0]).toMatchObject({ nombre: 'Oviedo', mesas: 400 });
    expect(t.filas[0].constitucion.sinDato).toBe(400);
  });

  it('central sin zonas en el panel (servidor antiguo) cae a concejos', () => {
    expect(filasJornada(panel({}, concejos), true).titulo).toBe('Concejo');
  });
});
