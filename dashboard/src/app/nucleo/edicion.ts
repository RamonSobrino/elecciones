import { Candidatura, HORAS, Mesa, TipoPendiente } from '../modelo';
import { participacionMesa } from './calculos';

export interface TipoEdicion {
  valor: TipoPendiente;
  texto: string;
}

export const TIPOS_EDICION: TipoEdicion[] = [
  { valor: 'PARTICIPACION_12', texto: 'Participación 12 h' },
  { valor: 'PARTICIPACION_14', texto: 'Participación 14 h' },
  { valor: 'PARTICIPACION_16', texto: 'Participación 16 h' },
  { valor: 'PARTICIPACION_18', texto: 'Participación 18 h' },
  { valor: 'ESCRUTINIO', texto: 'Escrutinio autonómico' },
  { valor: 'ESCRUTINIO_MUNICIPAL', texto: 'Escrutinio municipal' },
];

export const esEscrutinio = (t: TipoPendiente): boolean => t === 'ESCRUTINIO' || t === 'ESCRUTINIO_MUNICIPAL';

/** Valores del formulario, tal como se teclean (texto). */
export interface FormularioDatos {
  votantes: string;
  blancos: string;
  nulos: string;
  votos: Record<string, string>;
}

export interface ResultadoValidacion {
  /** Mensajes para mostrar, en orden. */
  errores: string[];
  /** Mensaje por campo: `votantes`, `blancos`, `nulos`, `v:SIGLAS`. */
  campos: Record<string, string>;
  /** Votos emitidos (candidaturas + blancos + nulos) si todos los campos son números válidos. */
  emitidos: number | null;
}

/** Entero >= 0 escrito con dígitos; null si está vacío o no es un entero. */
export function entero(texto: string | null | undefined): number | null {
  const t = (texto ?? '').trim();
  if (!/^\d{1,9}$/.test(t)) return null;
  return Number(t);
}

export function formularioVacio(candidaturas: Candidatura[]): FormularioDatos {
  return { votantes: '', blancos: '', nulos: '', votos: Object.fromEntries(candidaturas.map((c) => [c.siglas, ''])) };
}

/** Formulario precargado con el valor actual de la mesa para ese tipo (vacío si no hay dato). */
export function precargar(mesa: Mesa, tipo: TipoPendiente, candidaturas: Candidatura[]): FormularioDatos {
  const f = formularioVacio(candidaturas);
  if (!esEscrutinio(tipo)) {
    const hora = HORAS.find((h) => tipo === `PARTICIPACION_${h}`);
    const v = hora ? participacionMesa(mesa, hora) : null;
    if (v !== null) f.votantes = String(v);
    return f;
  }
  const e = tipo === 'ESCRUTINIO' ? mesa.escrutinio : mesa.escrutinioMunicipal;
  if (e) {
    f.votantes = String(e.votantes);
    f.blancos = String(e.blancos);
    f.nulos = String(e.nulos);
    for (const c of candidaturas) f.votos[c.siglas] = String(e.votos[c.siglas] ?? 0);
  }
  return f;
}

/** ¿Está el dato (mesa, tipo) fijado por coordinación? */
export function fijadoPorCoordinacion(mesa: Mesa, tipo: TipoPendiente): boolean {
  if (mesa.fijadosPorCoordinacion?.includes(tipo)) return true;
  if (tipo === 'ESCRUTINIO') return mesa.escrutinio?.porCoordinacion === true;
  if (tipo === 'ESCRUTINIO_MUNICIPAL') return mesa.escrutinioMunicipal?.porCoordinacion === true;
  return false;
}

/** Mismas reglas que el servidor (ValidadorEnvio): números válidos, votantes <= censo y suma = votantes. */
export function validar(tipo: TipoPendiente, censo: number, f: FormularioDatos, candidaturas: Candidatura[]): ResultadoValidacion {
  const errores: string[] = [];
  const campos: Record<string, string> = {};
  const poner = (campo: string, mensaje: string) => {
    campos[campo] = mensaje;
    errores.push(mensaje);
  };

  const votantes = entero(f.votantes);
  if (votantes === null) poner('votantes', 'Los votantes deben ser un número entero igual o mayor que 0.');
  else if (votantes > censo) poner('votantes', `Los votantes (${votantes}) superan el censo de la mesa (${censo}).`);

  if (!esEscrutinio(tipo)) return { errores, campos, emitidos: null };

  const blancos = entero(f.blancos);
  const nulos = entero(f.nulos);
  if (blancos === null) poner('blancos', 'Los votos en blanco deben ser un número entero igual o mayor que 0 (pon 0 si no hay).');
  if (nulos === null) poner('nulos', 'Los votos nulos deben ser un número entero igual o mayor que 0 (pon 0 si no hay).');
  const vacias: string[] = [];
  let suma = 0;
  let todoNumeros = blancos !== null && nulos !== null;
  for (const c of candidaturas) {
    const v = entero(f.votos[c.siglas]);
    if (v === null) {
      vacias.push(c.siglas);
      campos['v:' + c.siglas] = `Votos de ${c.siglas} no válidos.`;
      todoNumeros = false;
    } else suma += v;
  }
  if (vacias.length) errores.push(`Votos vacíos o no válidos en: ${vacias.join(', ')} (pon 0 si no tienen votos).`);

  let emitidos: number | null = null;
  if (todoNumeros) {
    emitidos = suma + (blancos as number) + (nulos as number);
    if (votantes !== null && emitidos !== votantes) {
      errores.push(
        `Las sumas no cuadran: candidaturas (${suma}) + blancos (${blancos}) + nulos (${nulos}) = ${emitidos}, pero los votantes son ${votantes}.`,
      );
    }
  }
  return { errores, campos, emitidos };
}

/** Cuerpo de POST /envios (EnvioEntrada). Solo se llama con el formulario ya validado. */
export interface EnvioEntrada {
  uuidCliente: string;
  mesa: string;
  tipo: TipoPendiente;
  votantes: number;
  votosBlancos?: number;
  votosNulos?: number;
  votosCandidaturas?: Record<string, number>;
  observaciones?: string;
  creadoEnMovil: string;
}

export function construirEnvio(
  mesa: string,
  tipo: TipoPendiente,
  f: FormularioDatos,
  candidaturas: Candidatura[],
  motivo: string,
  uuid: string,
  ahora: Date,
): EnvioEntrada {
  const envio: EnvioEntrada = {
    uuidCliente: uuid,
    mesa,
    tipo,
    votantes: entero(f.votantes) as number,
    creadoEnMovil: ahora.toISOString(),
  };
  if (esEscrutinio(tipo)) {
    envio.votosBlancos = entero(f.blancos) as number;
    envio.votosNulos = entero(f.nulos) as number;
    envio.votosCandidaturas = Object.fromEntries(candidaturas.map((c) => [c.siglas, entero(f.votos[c.siglas]) as number]));
  }
  const m = motivo.trim();
  if (m) envio.observaciones = m.slice(0, 1000);
  return envio;
}
