import { Candidatura, Circunscripcion, ConcejoApi } from '../modelo';
import { fichaConcejo, ordenarResumen, resumenConcejos } from './ayuntamientos';

const cands: Candidatura[] = [
  { siglas: 'PSOE', nombre: 'PSOE', orden: 1 },
  { siglas: 'PP', nombre: 'PP', orden: 2 },
  { siglas: 'VOX', nombre: 'Vox', orden: 3 },
];

const mesa = (codigo: string, esc: boolean) => ({
  codigo, colegio: '', censo: 100, p14: 40, p18: null,
  escrutinio: esc ? { votantes: 80, blancos: 0, nulos: 0, votos: {} } : null,
});

const MUN: Candidatura[] = [
  { siglas: 'AV', nombre: 'Agrupación vecinal', orden: 5 },
  { siglas: 'PSOE', nombre: 'PSOE', orden: 1 },
  { siglas: 'PP', nombre: 'PP', orden: 2 },
  { siglas: 'VOX', nombre: 'Vox', orden: 3 },
];

function concejo(nombre: string, over: Partial<ConcejoApi> = {}): ConcejoApi {
  return {
    nombre, ine: '33001', concejales: 9, censo: 200, mesas14: 2, censo14: 200, votantes14: 80, mesas18: 0,
    censo18: 0, votantes18: 0, mesasEscrutadas: 1, censoEscrutado: 100, votantes: 80, blancos: 4, nulos: 2,
    votos: { PSOE: 50, PP: 20, VOX: 6 },
    candidaturasMunicipales: MUN,
    municipal: { mesasEscrutadas: 1, censoEscrutado: 100, votantes: 80, blancos: 4, nulos: 2, votos: { PSOE: 40, PP: 14, AV: 20, VOX: 0 } },
    repartoConcejales: {
      escanos: { PSOE: 5, PP: 1, AV: 3 }, validos: 78, votosBarrera: 4, superanBarrera: ['PSOE', 'PP', 'AV'],
      ultimoEscano: { siglas: 'PP', cociente: 10 }, siguiente: { siglas: 'PSOE', cociente: 8.3, votosQueFaltan: 3 },
    },
    mesas: [mesa('a', true), mesa('b', false)],
    ...over,
  } as ConcejoApi;
}

const circs = [
  { nombre: 'Central', concejos: [concejo('Oviedo'), concejo('Álvarez', { mesasEscrutadas: 2, votos: { PSOE: 5, PP: 30, VOX: 0 },
    municipal: { mesasEscrutadas: 2, censoEscrutado: 200, votantes: 40, blancos: 0, nulos: 0, votos: { PSOE: 5, PP: 30, AV: 5, VOX: 0 } },
    repartoConcejales: { escanos: { PSOE: 1, PP: 8, AV: 0 }, validos: 40, votosBarrera: 2, superanBarrera: ['PSOE', 'PP'], ultimoEscano: null, siguiente: null } })] },
  { nombre: 'Oriental', concejos: [concejo('Llanes', { mesasEscrutadas: 0, votos: {}, municipal: undefined, concejales: null, repartoConcejales: null, ine: null })] },
] as unknown as Circunscripcion[];

describe('ayuntamientos', () => {
  it('resumen: líder, % escrutado y reparto en orden oficial', () => {
    const r = resumenConcejos(circs);
    expect(r.length).toBe(3);
    const oviedo = r.find((f) => f.nombre === 'Oviedo')!;
    expect(oviedo.pctEscrutado).toBe(50);
    expect(oviedo.lider?.siglas).toBe('PSOE');
    expect(oviedo.reparto).toEqual([
      { siglas: 'PSOE', concejales: 5 },
      { siglas: 'PP', concejales: 1 },
      { siglas: 'AV', concejales: 3 },
    ]);
    expect(oviedo.concejalesLider).toBe(5);
    expect(oviedo.lider?.pct).toBeCloseTo((100 * 40) / 78, 5);
    const llanes = r.find((f) => f.nombre === 'Llanes')!;
    expect(llanes.lider).toBeNull();
    expect(llanes.concejales).toBeNull();
    expect(llanes.reparto).toEqual([]);
  });

  it('ordena por nombre (con tildes), % escrutado y concejales de la primera fuerza', () => {
    const r = resumenConcejos(circs);
    expect(ordenarResumen(r, 'nombre', true).map((f) => f.nombre)).toEqual(['Álvarez', 'Llanes', 'Oviedo']);
    expect(ordenarResumen(r, 'nombre', false).map((f) => f.nombre)).toEqual(['Oviedo', 'Llanes', 'Álvarez']);
    expect(ordenarResumen(r, 'escrutado', false).map((f) => f.nombre)).toEqual(['Álvarez', 'Oviedo', 'Llanes']);
    expect(ordenarResumen(r, 'concejales', false).map((f) => f.nombre)).toEqual(['Álvarez', 'Oviedo', 'Llanes']);
  });

  it('filtra por nombre sin tildes ni mayúsculas', () => {
    const r = resumenConcejos(circs);
    expect(ordenarResumen(r, 'nombre', true, 'ALVAREZ').map((f) => f.nombre)).toEqual(['Álvarez']);
    expect(ordenarResumen(r, 'nombre', true, 'xyz')).toEqual([]);
  });

  it('ficha: usa el escrutinio municipal, con la agrupación local, barrera y participación', () => {
    const f = fichaConcejo(circs, cands, 'Central|Oviedo')!;
    expect(f.circunscripcion).toBe('Central');
    expect(f.concejales).toBe(9);
    expect(f.mesas).toBe(2);
    expect(f.mesasEscrutadas).toBe(1);
    expect(f.pctMesas).toBe(50);
    expect(f.pctCenso).toBe(50);
    expect(f.p14.pct).toBe(40);
    expect(f.p18.pct).toBeNull();
    // válidos = votos candidaturas municipales (74) + blancos (4)
    expect(f.validos).toBe(78);
    expect(f.blancos).toBe(4);
    expect(f.nulos).toBe(2);
    expect(f.filas.map((x) => x.siglas)).toEqual(['PSOE', 'PP', 'VOX', 'AV']);
    const av = f.filas.find((x) => x.siglas === 'AV')!;
    expect(av.votos).toBe(20);
    expect(av.concejales).toBe(3);
    expect(av.pct).toBeCloseTo((100 * 20) / 78, 5);
    const vox = f.filas.find((x) => x.siglas === 'VOX')!;
    expect(vox.supera).toBe(true); // sin votos no se marca
    expect(vox.concejales).toBe(0);
    expect(f.reparto?.siguiente?.votosQueFaltan).toBe(3);
  });

  it('ficha: marca la candidatura con votos que no llega a la barrera', () => {
    const co = concejo('Pequeño', { municipal: { mesasEscrutadas: 1, censoEscrutado: 100, votantes: 80, blancos: 0, nulos: 0, votos: { PSOE: 70, PP: 7, AV: 3, VOX: 0 } },
      repartoConcejales: { escanos: { PSOE: 8, PP: 1 }, validos: 80, votosBarrera: 4, superanBarrera: ['PSOE', 'PP'], ultimoEscano: null, siguiente: null } });
    const f = fichaConcejo([{ nombre: 'C', concejos: [co] }] as unknown as Circunscripcion[], cands, 'C|Pequeño')!;
    expect(f.filas.find((x) => x.siglas === 'AV')!.supera).toBe(false);
    expect(f.filas.find((x) => x.siglas === 'PSOE')!.supera).toBe(true);
  });

  it('ficha: el voto autonómico va aparte y sin concejales', () => {
    const f = fichaConcejo(circs, cands, 'Central|Oviedo')!;
    expect(f.autonomico.filas.map((x) => x.siglas)).toEqual(['PSOE', 'PP', 'VOX']);
    expect(f.autonomico.filas[0].votos).toBe(50);
    expect(f.autonomico.validos).toBe(80);
    expect(f.autonomico.pctMesas).toBe(50);
  });

  it('ficha: sin datos municipales todo es cero', () => {
    const f = fichaConcejo(circs, cands, 'Oriental|Llanes')!;
    expect(f.mesasEscrutadas).toBe(0);
    expect(f.validos).toBe(0);
    expect(f.filas.every((x) => x.votos === 0)).toBe(true);
  });

  it('ficha: sin concejales no hay reparto ni marca de barrera; clave desconocida da null', () => {
    const f = fichaConcejo(circs, cands, 'Oriental|Llanes')!;
    expect(f.reparto).toBeNull();
    expect(f.filas.every((x) => x.supera)).toBe(true);
    expect(fichaConcejo(circs, cands, 'Central|Nadie')).toBeNull();
  });
});
