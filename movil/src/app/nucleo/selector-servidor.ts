/** Lógica pura (sin Angular) para elegir el servidor activo entre varias URLs candidatas. */

export const CLAVE_ULTIMO_BUENO = 'interventores.servidorActivo';
export const TIMEOUT_SONDEO_MS = 3000;

/** Convierte "https://a.com, http://192.168.1.5:8099/" en ["https://a.com/api", "http://192.168.1.5:8099/api"]. */
export function parsearUrls(lista: string, sufijo = '/api'): string[] {
  const salida: string[] = [];
  for (const parte of lista.split(',')) {
    const base = parte.trim().replace(/\/+$/, '');
    if (!base || base.startsWith('__')) continue; // vacío o marcador sin sustituir
    const url = base + sufijo;
    if (!salida.includes(url)) salida.push(url);
  }
  return salida;
}

/** Nombre corto para mostrar: el host, o "red local" si es una IP privada / localhost. */
export function etiquetaServidor(base: string): string {
  try {
    const host = new URL(base).hostname;
    if (
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)/.test(host) ||
      host === 'localhost' ||
      host === '10.0.2.2'
    ) {
      return 'red local';
    }
    return host;
  } catch {
    return base;
  }
}

export type Sondeo = (url: string, timeoutMs: number) => Promise<boolean>;

/** GET <base>/salud con timeout; true solo si responde 200. */
export const sondeoFetch: Sondeo = async (url, timeoutMs) => {
  const control = new AbortController();
  const t = setTimeout(() => control.abort(), timeoutMs);
  try {
    const r = await fetch(`${url}/salud`, { signal: control.signal, cache: 'no-store' });
    return r.status === 200;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
};

export interface AlmacenClave {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
}

export class SelectorServidor {
  private actual: string;
  private enCurso: Promise<string> | null = null;
  /** Se llama cuando cambia el servidor activo. */
  alCambiar: (base: string) => void = () => {};

  constructor(
    readonly candidatas: string[],
    private readonly sondeo: Sondeo = sondeoFetch,
    private readonly almacen: AlmacenClave | null = null,
    private readonly timeoutMs = TIMEOUT_SONDEO_MS,
  ) {
    this.actual = this.leerUltimoBueno() ?? candidatas[0] ?? '';
  }

  base(): string {
    return this.actual;
  }

  private leerUltimoBueno(): string | null {
    try {
      const v = this.almacen?.getItem(CLAVE_ULTIMO_BUENO) ?? null;
      return v && this.candidatas.includes(v) ? v : null;
    } catch {
      return null;
    }
  }

  /** Orden de prueba: el último bueno primero y luego las demás en su orden de prioridad. */
  private orden(): string[] {
    const ultimo = this.leerUltimoBueno();
    return ultimo ? [ultimo, ...this.candidatas.filter((c) => c !== ultimo)] : [...this.candidatas];
  }

  /**
   * Sondea las candidatas en orden y deja activa la primera que responde 200.
   * Si ninguna responde se conserva la actual (los envíos siguen en cola). Las llamadas simultáneas comparten el sondeo.
   */
  elegir(): Promise<string> {
    if (this.candidatas.length <= 1) return Promise.resolve(this.actual);
    this.enCurso ??= this.sondear().finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  private async sondear(): Promise<string> {
    for (const url of this.orden()) {
      if (await this.sondeo(url, this.timeoutMs)) {
        this.fijar(url);
        break;
      }
    }
    return this.actual;
  }

  private fijar(url: string): void {
    try {
      this.almacen?.setItem(CLAVE_ULTIMO_BUENO, url);
    } catch {
      /* sin almacenamiento */
    }
    if (url !== this.actual) {
      this.actual = url;
      this.alCambiar(url);
    }
  }

  /**
   * Un error de red (no un 4xx/5xx) en `baseFallida`: vuelve a sondear. Devuelve la base a usar;
   * si es distinta de la que falló, el llamante puede reintentar contra ella.
   */
  async alFallarRed(baseFallida: string): Promise<string> {
    // Si otra llamada ya cambió de servidor, no hace falta sondear de nuevo.
    if (baseFallida !== this.actual) return this.actual;
    return this.elegir();
  }
}
