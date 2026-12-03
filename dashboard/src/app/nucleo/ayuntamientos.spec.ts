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

function concejo(nombre: string, over: Partial<ConcejoApi> = {}): ConcejoApi {
  return {
    nombre, ine: '33001', concejales: 9, censo: 200, mesas14: 2, censo14: 200, votantes14: 80, mesas18: 0,
    censo18: 0, votantes18: 0, mesasEscrutadas: 1, censoEscrutado: 100, votantes: 80, blancos: 4, nulos: 2,
    votos: { PSOE: 50, PP: 20, VOX: 6 },
    repartoConcejales: {
      escanos: { PSOE: 6, PP: 3, VOX: 0 }, validos: 80, votosBarrera: 4, superanBarrera: ['PSOE', 'PP'],
      ultimoEscano: { siglas: 'PP', cociente: 10 }, siguiente: { siglas: 'PSOE', cociente: 8.3, votosQueFaltan: 3 },
    },
    mesas: [mesa('a', true), mesa('b', false)],
    ...over,
  } as ConcejoApi;
}

const circs = [
  { nombre: 'Central', concejos: [concejo('Oviedo'), concejo('Álvarez', { mesasEscrutadas: 2, votos: { PSOE: 5, PP: 30, VOX: 0 },
    repartoConcejales: { escanos: { PSOE: 1, PP: 8, VOX: 0 }, validos: 39, votosBarrera: 2, superanBarrera: ['PSOE', 'PP'], ultimoEscano: null, siguiente: null } })] },
  { nombre: 'Oriental', concejos: [concejo('Llanes', { mesasEscrutadas: 0, votos: {}, concejales: null, repartoConcejales: null, ine: null })] },
] as unknown as Circunscripcion[];

describe('ayuntamientos', () => {
  it('resumen: líder, % escrutado y reparto en orden oficial', () => {
    const r = resumenConcejos(circs, cands);
    expect(r.length).toBe(3);
    const oviedo = r.find((f) => f.nombre === 'Oviedo')!;
    expect(oviedo.pctEscrutado).toBe(50);
    expect(oviedo.lider?.siglas).toBe('PSOE');
    expect(oviedo.reparto).toEqual([{ siglas: 'PSOE', concejales: 6 }, { siglas: 'PP', concejales: 3 }]);
    expect(oviedo.concejalesLider).toBe(6);
    const llanes = r.find((f) => f.nombre === 'Llanes')!;
    expect(llanes.lider).toBeNull();
    expect(llanes.concejales).toBeNull();
    expect(llanes.reparto).toEqual([]);
  });

  it('ordena por nombre (con tildes), % escrutado y concejales de la primera fuerza', () => {
    const r = resumenConcejos(circs, cands);
    expect(ordenarResumen(r, 'nombre', true).map((f) => f.nombre)).toEqual(['Álvarez', 'Llanes', 'Oviedo']);
    expect(ordenarResumen(r, 'nombre', false).map((f) => f.nombre)).toEqual(['Oviedo', 'Llanes', 'Álvarez']);
    expect(ordenarResumen(r, 'escrutado', false).map((f) => f.nombre)).toEqual(['Álvarez', 'Oviedo', 'Llanes']);
    expect(ordenarResumen(r, 'concejales', false).map((f) => f.nombre)).toEqual(['Álvarez', 'Oviedo', 'Llanes']);
  });

  it('filtra por nombre sin tildes ni mayúsculas', () => {
    const r = resumenConcejos(circs, cands);
    expect(ordenarResumen(r, 'nombre', true, 'ALVAREZ').map((f) => f.nombre)).toEqual(['Álvarez']);
    expect(ordenarResumen(r, 'nombre', true, 'xyz')).toEqual([]);
  });

  it('ficha: extrae el concejo, marca quien no llega a la barrera y la participación', () => {
    const f = fichaConcejo(circs, cands, 'Central|Oviedo')!;
    expect(f.circunscripcion).toBe('Central');
    expect(f.concejales).toBe(9);
    expect(f.mesas).toBe(2);
    expect(f.pctMesas).toBe(50);
    expect(f.p14.pct).toBe(40);
    expect(f.p18.pct).toBeNull();
    expect(f.validos).toBe(80);
    const vox = f.filas.find((x) => x.siglas === 'VOX')!;
    expect(vox.supera).toBe(false);
    expect(vox.concejales).toBe(0);
    expect(f.filas.find((x) => x.siglas === 'PSOE')!.supera).toBe(true);
    expect(f.reparto?.siguiente?.votosQueFaltan).toBe(3);
  });

  it('ficha: sin concejales no hay reparto ni marca de barrera; clave desconocida da null', () => {
    const f = fichaConcejo(circs, cands, 'Oriental|Llanes')!;
    expect(f.reparto).toBeNull();
    expect(f.filas.every((x) => x.supera)).toBe(true);
    expect(fichaConcejo(circs, cands, 'Central|Nadie')).toBeNull();
  });
});
