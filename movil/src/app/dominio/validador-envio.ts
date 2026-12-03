import { esEscrutinio, horaDeTipo, TipoEnvio } from './modelos';

/** Participación ya enviada de la misma mesa, para comparar horas. */
export interface ParticipacionPrevia {
  tipo: TipoEnvio;
  votantes: number;
}

/** Datos tal como los escribe la persona: un campo vacío o ilegible es null o NaN. */
export interface DatosValidables {
  tipo: TipoEnvio;
  votantes: number | null;
  votosBlancos?: number | null;
  votosNulos?: number | null;
  votosCandidaturas?: Record<string, number | null> | null;
}

const esEntero = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isInteger(n);

/** Suma de los votos de candidaturas (los campos vacíos cuentan 0). */
export function sumaCandidaturas(votos: Record<string, number | null> | null | undefined): number {
  return Object.values(votos ?? {}).reduce<number>((total, v) => total + (esEntero(v) ? v : 0), 0);
}

/**
 * Reglas de coherencia de los datos de una mesa. Son las mismas que aplica el servidor
 * (que tiene la última palabra): se comprueban antes de guardar el envío en el móvil.
 * Servicio puro: sin estado ni dependencias.
 */
export class ValidadorEnvio {
  /**
   * Avisos no bloqueantes: los votantes no deberían ser menos que los de una hora anterior
   * (ni más que los de una hora posterior) ya enviada.
   */
  avisos(tipo: TipoEnvio, votantes: number | null, previas: ParticipacionPrevia[]): string[] {
    const hora = horaDeTipo(tipo);
    if (hora === undefined || !esEntero(votantes)) return [];
    const avisos: string[] = [];
    for (const p of previas) {
      const h = horaDeTipo(p.tipo);
      if (h === undefined || h === hora) continue;
      if (h < hora && votantes < p.votantes) {
        avisos.push(`A las ${h}:00 enviaste ${p.votantes} votantes y ahora pones ${votantes}: debería ser igual o mayor.`);
      } else if (h > hora && votantes > p.votantes) {
        avisos.push(`A las ${h}:00 enviaste ${p.votantes} votantes y ahora pones ${votantes}: debería ser igual o menor.`);
      }
    }
    return avisos;
  }

  validar(d: DatosValidables, censo: number, siglasValidas: string[]): string[] {
    const errores: string[] = [];

    if (!esEntero(d.votantes)) {
      return ['Indica el número de votantes.'];
    }
    if (d.votantes < 0) {
      errores.push('Los votantes no pueden ser negativos.');
    }
    if (d.votantes > censo) {
      errores.push(`Los votantes (${d.votantes}) superan el censo de la mesa (${censo}).`);
    }

    if (!esEscrutinio(d.tipo)) {
      const traeVotos =
        (d.votosCandidaturas != null && Object.keys(d.votosCandidaturas).length > 0) ||
        (d.votosBlancos != null) ||
        (d.votosNulos != null);
      if (traeVotos) errores.push('Un dato de participación solo lleva el número de votantes.');
      return errores;
    }

    if (!esEntero(d.votosBlancos) || !esEntero(d.votosNulos) || d.votosCandidaturas == null) {
      errores.push('El escrutinio necesita votos en blanco, nulos y de cada candidatura.');
      return errores;
    }
    if (d.votosBlancos < 0) errores.push('Los votos en blanco no pueden ser negativos.');
    if (d.votosNulos < 0) errores.push('Los votos nulos no pueden ser negativos.');

    const votos = d.votosCandidaturas;
    const desconocidas = Object.keys(votos).filter((s) => !siglasValidas.includes(s)).sort();
    if (desconocidas.length) errores.push(`Candidaturas desconocidas: ${desconocidas.join(', ')}.`);

    const faltan = siglasValidas.filter((s) => !(s in votos)).sort();
    if (faltan.length) errores.push(`Faltan votos de: ${faltan.join(', ')} (pon 0 si no tienen votos).`);

    const negativos = Object.entries(votos)
      .filter(([, v]) => !esEntero(v) || v < 0)
      .map(([siglas]) => siglas)
      .sort();
    if (negativos.length) {
      errores.push(`Votos vacíos o negativos en: ${negativos.join(', ')}.`);
      return errores;
    }

    const candidaturas = sumaCandidaturas(votos);
    const emitidos = candidaturas + d.votosBlancos + d.votosNulos;
    if (emitidos !== d.votantes) {
      errores.push(
        `Las sumas no cuadran: candidaturas (${candidaturas}) + blancos (${d.votosBlancos}) + nulos (${d.votosNulos}) = ${emitidos}, pero los votantes son ${d.votantes}.`,
      );
    }
    return errores;
  }
}
