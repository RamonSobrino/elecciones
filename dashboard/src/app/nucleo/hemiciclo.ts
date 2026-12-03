export interface Escano {
  /** Coordenadas con el centro del semicírculo en (0, 0); el radio exterior vale 1 y "arriba" es y negativo. */
  x: number;
  y: number;
  fila: number;
  /** Ángulo en radianes: π es el extremo izquierdo y 0 el derecho. */
  angulo: number;
}

export interface DisposicionHemiciclo {
  /** Escaños ordenados de izquierda a derecha (por ángulo decreciente). */
  escanos: Escano[];
  radioEscano: number;
}

/** Reparte `total` escaños entre las filas en proporción a su radio (método del mayor resto). */
function escanosPorFila(total: number, radios: number[]): number[] {
  const suma = radios.reduce((a, b) => a + b, 0);
  const exactos = radios.map((r) => (total * r) / suma);
  const reparto = exactos.map(Math.floor);
  let faltan = total - reparto.reduce((a, b) => a + b, 0);
  const porResto = exactos.map((e, i) => ({ i, resto: e - Math.floor(e) })).sort((a, b) => b.resto - a.resto);
  for (let k = 0; faltan > 0; k++, faltan--) reparto[porResto[k % porResto.length].i]++;
  return reparto;
}

/**
 * Posiciones de los escaños de un hemiciclo en filas concéntricas. El resultado va ordenado de izquierda a
 * derecha, de modo que asignar escaños a candidaturas en orden da bloques en forma de cuña.
 */
export function posicionesEscanos(total = 45, filas = 5, radioInterior = 0.4): DisposicionHemiciclo {
  const radios = Array.from({ length: filas }, (_, i) =>
    filas === 1 ? 1 : radioInterior + ((1 - radioInterior) * i) / (filas - 1),
  );
  const cuantos = escanosPorFila(total, radios);
  const escanos: Escano[] = [];
  radios.forEach((radio, fila) => {
    const n = cuantos[fila];
    for (let j = 0; j < n; j++) {
      const angulo = n === 1 ? Math.PI / 2 : Math.PI - (j * Math.PI) / (n - 1);
      escanos.push({ x: radio * Math.cos(angulo), y: -radio * Math.sin(angulo), fila, angulo });
    }
  });
  // Izquierda a derecha; a igual ángulo, de la fila exterior a la interior.
  escanos.sort((a, b) => b.angulo - a.angulo || b.fila - a.fila);

  const separacionFilas = filas > 1 ? (1 - radioInterior) / (filas - 1) : 1;
  const separacionArco = Math.min(...radios.map((r, i) => (cuantos[i] > 1 ? (Math.PI * r) / (cuantos[i] - 1) : Infinity)));
  return { escanos, radioEscano: 0.45 * Math.min(separacionFilas, separacionArco) };
}

/** Siglas de cada escaño, de izquierda a derecha, según el orden de las candidaturas; null si queda sin asignar. */
export function asignarEscanos(
  total: number,
  ordenSiglas: string[],
  escanos: Record<string, number>,
): (string | null)[] {
  const lista: (string | null)[] = [];
  for (const s of ordenSiglas) for (let i = 0; i < (escanos[s] ?? 0); i++) lista.push(s);
  while (lista.length < total) lista.push(null);
  return lista.slice(0, total);
}
