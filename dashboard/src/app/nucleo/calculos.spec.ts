import { Bloque, Mesa } from '../modelo';
import {
  estaPendiente,
  filasResultado,
  masVotada,
  normalizar,
  participacion,
  participaciones,
  participacionMesa,
  ultimaParticipacion,
  porcentaje,
  progresoEscrutinio,
  progresoMunicipal,
  votosValidos,
} from './calculos';

const bloque = (parcial: Partial<Bloque> = {}): Bloque => ({
  mesas: 10, censo: 8000, mesas14: 4, censo14: 3000, votantes14: 600, mesas18: 0, censo18: 0, votantes18: 0,
  mesasEscrutadas: 5, censoEscrutado: 2000, votantes: 1500, blancos: 20, nulos: 10,
  votos: { PSOE: 700, PP: 500, VOX: 280 }, ...parcial,
});

describe('cálculos del panel', () => {
  it('porcentaje evita dividir por cero', () => {
    expect(porcentaje(1, 4)).toBe(25);
    expect(porcentaje(1, 0)).toBe(0);
  });

  it('votos válidos = candidaturas + blancos (sin nulos)', () => {
    expect(votosValidos(bloque())).toBe(1500);
  });

  it('progreso del escrutinio por mesas y por censo', () => {
    const p = progresoEscrutinio(bloque());
    expect(p.pctMesas).toBe(50);
    expect(p.pctCenso).toBe(25);
  });

  it('participación usa solo las mesas que han comunicado la hora', () => {
    const b = bloque();
    expect(participacion(b, 14)).toEqual({ pct: 20, mesas: 4, mesasTotal: 10 });
    expect(participacion(b, 18).pct).toBeNull();
  });

  it('progreso municipal y pendiente de escrutinio municipal', () => {
    const p = progresoMunicipal(bloque({ mesasEscrutadasMunicipal: 2, censoEscrutadoMunicipal: 1000 }));
    expect(p.pctMesas).toBe(20);
    expect(progresoMunicipal(bloque()).pctMesas).toBe(0);
    const m: Mesa = { codigo: 'x', colegio: 'c', censo: 100, p14: null, p18: null, escrutinio: { votantes: 1, blancos: 0, nulos: 0, votos: {} } };
    expect(estaPendiente(m, 'ESCRUTINIO_MUNICIPAL')).toBe(true);
    expect(estaPendiente({ ...m, escrutinioMunicipal: m.escrutinio }, 'ESCRUTINIO_MUNICIPAL')).toBe(false);
    expect(estaPendiente(m, 'ESCRUTINIO')).toBe(false);
  });

  it('participación a las 12 y a las 16, y campos ausentes como sin datos', () => {
    const b = bloque({ mesas12: 6, censo12: 4000, votantes12: 400, mesas16: 2, censo16: 1000, votantes16: 350 });
    expect(participacion(b, 12)).toEqual({ pct: 10, mesas: 6, mesasTotal: 10 });
    expect(participacion(b, 16)).toEqual({ pct: 35, mesas: 2, mesasTotal: 10 });
    expect(participaciones(b).map((p) => p.hora)).toEqual([12, 14, 16, 18]);
    expect(participacion(bloque(), 12).pct).toBeNull();
  });

  it('última hora con datos', () => {
    expect(ultimaParticipacion(bloque())).toEqual({ hora: 14, pct: 20 });
    expect(ultimaParticipacion(bloque({ mesas12: 1, censo12: 100, votantes12: 10, mesas16: 1, censo16: 100, votantes16: 30 }))).toEqual({ hora: 16, pct: 30 });
    expect(ultimaParticipacion(bloque({ mesas14: 0, censo14: 0, votantes14: 0 }))).toBeNull();
  });

  it('participación y pendientes de mesa a las horas nuevas', () => {
    const m: Mesa = { codigo: 'x', colegio: 'c', censo: 100, p12: 5, p14: null, p16: null, p18: null, escrutinio: null };
    expect(participacionMesa(m, 12)).toBe(5);
    expect(participacionMesa(m, 16)).toBeNull();
    expect(estaPendiente(m, 'PARTICIPACION_12')).toBe(false);
    expect(estaPendiente(m, 'PARTICIPACION_16')).toBe(true);
  });

  it('filas de resultado en el orden de las candidaturas con % sobre válidos', () => {
    const filas = filasResultado(
      bloque(),
      [
        { siglas: 'PP', nombre: 'PP', orden: 2 },
        { siglas: 'PSOE', nombre: 'PSOE', orden: 1 },
        { siglas: 'FORO', nombre: 'Foro', orden: 3 },
      ],
      { PSOE: 3 },
    );
    expect(filas.map((f) => f.siglas)).toEqual(['PSOE', 'PP', 'FORO']);
    expect(filas[0].pct).toBeCloseTo((100 * 700) / 1500);
    expect(filas[0].escanos).toBe(3);
    expect(filas[2]).toMatchObject({ votos: 0, pct: 0, escanos: 0 });
  });

  it('candidatura más votada', () => {
    expect(masVotada(bloque())?.siglas).toBe('PSOE');
    expect(masVotada(bloque({ votos: {} }))).toBeNull();
  });

  it('pendientes por tipo', () => {
    const m: Mesa = { codigo: 'x', colegio: 'c', censo: 100, p14: 10, p18: null, escrutinio: null };
    expect(estaPendiente(m, 'PARTICIPACION_14')).toBe(false);
    expect(estaPendiente(m, 'PARTICIPACION_18')).toBe(true);
    expect(estaPendiente(m, 'ESCRUTINIO')).toBe(true);
  });

  it('normaliza tildes y mayúsculas', () => {
    expect(normalizar(' Gijón ')).toBe('gijon');
  });
});
