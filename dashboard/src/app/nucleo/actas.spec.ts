import { Acta, agruparActas, formatoTamano, limitarZoom, nombreFichero, numActas, ordenPlano, quienSubio, textoIndicador, totalActas } from './actas';

const acta = (id: number, tipo: string, recibidaEn: string): Acta => ({
  id, mesa: '33-001-01-001-A', tipo, usuario: 'u', nombre: 'Ana López', perfil: 'INTERVENTOR', bytes: 500000, contentType: 'image/jpeg', recibidaEn,
});

describe('actas', () => {
  it('indicador: cuenta por tipo y tolera que falte el campo', () => {
    expect(numActas(undefined, 'ESCRUTINIO')).toBe(0);
    expect(numActas({ ESCRUTINIO: 2 }, 'ESCRUTINIO')).toBe(2);
    expect(numActas({ ESCRUTINIO: 2 }, 'ESCRUTINIO_MUNICIPAL')).toBe(0);
    expect(totalActas({ ESCRUTINIO: 2, ESCRUTINIO_MUNICIPAL: 1 })).toBe(3);
    expect(totalActas(null)).toBe(0);
  });

  it('texto accesible con singular y plural', () => {
    expect(textoIndicador(1, 'ESCRUTINIO')).toBe('1 foto del acta del escrutinio autonómico');
    expect(textoIndicador(3, 'ESCRUTINIO_MUNICIPAL')).toBe('3 fotos del acta del escrutinio municipal');
  });

  it('agrupa por tipo (autonómico primero) y ordena por recepción', () => {
    const g = agruparActas([
      acta(1, 'ESCRUTINIO_MUNICIPAL', '2026-12-03T21:00:00Z'),
      acta(3, 'ESCRUTINIO', '2026-12-03T21:10:00Z'),
      acta(2, 'ESCRUTINIO', '2026-12-03T20:50:00Z'),
    ]);
    expect(g.map((x) => x.tipo)).toEqual(['ESCRUTINIO', 'ESCRUTINIO_MUNICIPAL']);
    expect(g[0].actas.map((a) => a.id)).toEqual([2, 3]);
    expect(ordenPlano(g).map((a) => a.id)).toEqual([2, 3, 1]);
  });

  it('omite grupos vacíos', () => {
    expect(agruparActas([acta(1, 'ESCRUTINIO_MUNICIPAL', '2026-12-03T21:00:00Z')]).map((x) => x.tipo)).toEqual(['ESCRUTINIO_MUNICIPAL']);
    expect(agruparActas([])).toEqual([]);
  });

  it('nombre de fichero y textos', () => {
    expect(nombreFichero('33-001-01-001-A', 'ESCRUTINIO_MUNICIPAL', 2)).toBe('33-001-01-001-A-escrutinio_municipal-2.jpg');
    expect(nombreFichero('M', 'ESCRUTINIO', 1, 'image/png')).toBe('M-escrutinio-1.png');
    expect(quienSubio(acta(1, 'ESCRUTINIO', ''))).toBe('Ana López · Interventor');
    expect(formatoTamano(300 * 1024)).toBe('300 KB');
    expect(formatoTamano(2.5 * 1024 * 1024)).toBe('2,5 MB');
  });

  it('limita el zoom', () => {
    expect(limitarZoom(0.2)).toBe(1);
    expect(limitarZoom(99)).toBe(6);
    expect(limitarZoom(2)).toBe(2);
  });
});
