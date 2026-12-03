/** Evento ya completo de un flujo Server-Sent Events. */
export interface EventoSse {
  evento: string;
  datos: string;
}

export interface ResultadoSse {
  eventos: EventoSse[];
  /** Texto aún incompleto: se pasa como `resto` en la siguiente llamada. */
  resto: string;
}

/**
 * Analiza un flujo SSE de forma incremental. Función pura: recibe lo que quedó sin procesar y el trozo nuevo
 * y devuelve los eventos completos y lo que sigue pendiente. Tolera trozos partidos en cualquier punto
 * (también entre \r y \n), ignora comentarios (": ping") y junta varias líneas `data:`.
 */
export function analizarSse(resto: string, trozo: string): ResultadoSse {
  let texto = resto + trozo;
  // Un \r final puede ser la mitad de un \r\n: se espera al siguiente trozo para decidirlo.
  let cola = '';
  if (texto.endsWith('\r')) {
    cola = '\r';
    texto = texto.slice(0, -1);
  }
  texto = texto.replace(/\r\n|\r/g, '\n');

  const eventos: EventoSse[] = [];
  let inicio = 0;
  for (;;) {
    const fin = texto.indexOf('\n\n', inicio);
    if (fin < 0) break;
    const evento = interpretarBloque(texto.slice(inicio, fin));
    if (evento) eventos.push(evento);
    inicio = fin + 2;
  }
  return { eventos, resto: texto.slice(inicio) + cola };
}

function interpretarBloque(bloque: string): EventoSse | null {
  let evento = 'message';
  const datos: string[] = [];
  let hayDatos = false;
  for (const linea of bloque.split('\n')) {
    if (linea === '' || linea.startsWith(':')) continue;
    const dos = linea.indexOf(':');
    const campo = dos < 0 ? linea : linea.slice(0, dos);
    let valor = dos < 0 ? '' : linea.slice(dos + 1);
    if (valor.startsWith(' ')) valor = valor.slice(1);
    if (campo === 'event') evento = valor;
    else if (campo === 'data') {
      datos.push(valor);
      hayDatos = true;
    }
  }
  return hayDatos ? { evento, datos: datos.join('\n') } : null;
}

/** Número de versión de un evento "version" (`{"version": N}`), o null si no es uno válido. */
export function versionDeEvento(evento: EventoSse): number | null {
  if (evento.evento !== 'version') return null;
  try {
    const v = JSON.parse(evento.datos)?.version;
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}
