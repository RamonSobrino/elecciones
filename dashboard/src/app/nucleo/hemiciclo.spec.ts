import { asignarEscanos, posicionesEscanos } from './hemiciclo';

describe('posicionesEscanos', () => {
  const { escanos, radioEscano } = posicionesEscanos(45, 5);

  it('genera 45 escaños dentro del semicírculo', () => {
    expect(escanos.length).toBe(45);
    for (const e of escanos) {
      expect(e.y).toBeLessThanOrEqual(1e-9);
      expect(Math.hypot(e.x, e.y)).toBeLessThanOrEqual(1 + 1e-9);
    }
  });

  it('van ordenados de izquierda a derecha', () => {
    expect(escanos[0].x).toBeLessThan(-0.4);
    expect(escanos[44].x).toBeGreaterThanOrEqual(0.4 - 1e-9);
    for (let i = 1; i < escanos.length; i++) expect(escanos[i].angulo).toBeLessThanOrEqual(escanos[i - 1].angulo);
  });

  it('el escaño 23 (índice 22) queda en el centro, donde se dibuja la mayoría', () => {
    expect(Math.abs(escanos[22].x)).toBeLessThan(1e-9);
  });

  it('no se solapan', () => {
    let minima = Infinity;
    for (let i = 0; i < escanos.length; i++)
      for (let j = i + 1; j < escanos.length; j++)
        minima = Math.min(minima, Math.hypot(escanos[i].x - escanos[j].x, escanos[i].y - escanos[j].y));
    expect(minima).toBeGreaterThan(2 * radioEscano);
  });

  it('usa 5 filas con escaños proporcionales al radio y radio de punto uniforme', () => {
    const porFila = [0, 1, 2, 3, 4].map((f) => escanos.filter((e) => e.fila === f).length);
    expect(porFila.reduce((a, b) => a + b, 0)).toBe(45);
    for (let f = 1; f < 5; f++) expect(porFila[f]).toBeGreaterThanOrEqual(porFila[f - 1]);
    expect(porFila).toEqual([5, 7, 9, 11, 13]);
  });

  it('a igual ángulo va primero la fila exterior', () => {
    const centro = escanos.filter((e) => Math.abs(e.x) < 1e-9).map((e) => e.fila);
    expect(centro).toEqual([4, 3, 2, 1, 0]);
  });

  it('funciona con otros totales', () => {
    expect(posicionesEscanos(7, 2).escanos.length).toBe(7);
    expect(posicionesEscanos(1, 1).escanos.length).toBe(1);
  });
});

describe('asignarEscanos', () => {
  it('respeta el orden de candidaturas y deja vacíos los sin asignar', () => {
    const r = asignarEscanos(6, ['A', 'B', 'C'], { B: 2, A: 3 });
    expect(r).toEqual(['A', 'A', 'A', 'B', 'B', null]);
  });
});
