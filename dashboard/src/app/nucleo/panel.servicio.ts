import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject, signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { EstadoConexion, Panel } from '../modelo';
import { Sesion } from './sesion';
import { analizarSse, versionDeEvento } from './sse';

/** `fetch` inyectable para poder simular el flujo SSE en las pruebas. */
export const FETCH = new InjectionToken<typeof fetch>('FETCH', {
  providedIn: 'root',
  factory: () => (entrada, opciones) => globalThis.fetch(entrada, opciones),
});

/** Esperas entre reconexiones del flujo en directo (la última se repite). */
export const ESPERAS_RECONEXION_MS = [1000, 2000, 5000, 10000];
export const REFRESCO_SEGURIDAD_MS = 30000;
/** Fallos seguidos a partir de los cuales se muestra "sin conexión" en vez de "reconectando". */
const FALLOS_SIN_CONEXION = 3;

@Injectable({ providedIn: 'root' })
export class PanelServicio {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);
  private readonly fetchFn = inject(FETCH);

  readonly panel = signal<Panel | null>(null);
  readonly conexion = signal<EstadoConexion>('reconectando');
  readonly ultimaActualizacion = signal<Date | null>(null);
  readonly errorCarga = signal<string | null>(null);

  private activo = false;
  private versionActual = -1;
  private cargando = false;
  private pendiente = false;
  private abortar: AbortController | null = null;
  private temporizador: ReturnType<typeof setInterval> | null = null;

  iniciar(): void {
    if (this.activo) return;
    this.activo = true;
    this.abortar = new AbortController();
    this.conexion.set('reconectando');
    this.pedirPanel();
    this.temporizador = setInterval(() => this.pedirPanel(), REFRESCO_SEGURIDAD_MS);
    void this.bucleEventos(this.abortar.signal);
  }

  detener(): void {
    this.activo = false;
    this.abortar?.abort();
    this.abortar = null;
    if (this.temporizador) clearInterval(this.temporizador);
    this.temporizador = null;
    this.panel.set(null);
    this.ultimaActualizacion.set(null);
    this.errorCarga.set(null);
    this.versionActual = -1;
    this.cargando = false;
    this.pendiente = false;
  }

  /** Llega una versión por el flujo en directo: si es nueva, se vuelve a pedir el panel. */
  alRecibirVersion(version: number): void {
    if (version > this.versionActual) this.pedirPanel();
  }

  /** Pide el panel; si ya hay una petición en curso, encola una sola más. */
  pedirPanel(): void {
    if (!this.activo) return;
    if (this.cargando) {
      this.pendiente = true;
      return;
    }
    this.cargando = true;
    this.http.get<Panel>(`${environment.urlApi}/coordinacion/panel`).subscribe({
      next: (panel) => {
        this.cargando = false;
        if (!this.activo) return;
        // Las respuestas llegan en orden, pero nunca se retrocede a una versión anterior.
        if (panel.version >= this.versionActual) {
          this.versionActual = panel.version;
          this.panel.set(panel);
        }
        this.ultimaActualizacion.set(new Date());
        this.errorCarga.set(null);
        this.seguirConLaCola();
      },
      error: (e: unknown) => {
        this.cargando = false;
        this.pendiente = false;
        if (e instanceof HttpErrorResponse && e.status === 401) return; // el interceptor cierra la sesión
        this.errorCarga.set('No se pudo cargar el panel. Se reintentará solo.');
      },
    });
  }

  private seguirConLaCola(): void {
    if (this.pendiente) {
      this.pendiente = false;
      this.pedirPanel();
    }
  }

  private async bucleEventos(senal: AbortSignal): Promise<void> {
    let fallos = 0;
    while (this.activo && !senal.aborted) {
      try {
        const token = this.sesion.token();
        const respuesta = await this.fetchFn(`${environment.urlApi}/coordinacion/panel/eventos`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' },
          signal: senal,
        });
        if (respuesta.status === 401) {
          this.sesion.cerrar();
          return;
        }
        if (!respuesta.ok || !respuesta.body) throw new Error(`HTTP ${respuesta.status}`);
        fallos = 0;
        this.conexion.set('en directo');
        await this.leerFlujo(respuesta.body, senal);
      } catch {
        if (!this.activo || senal.aborted) return;
      }
      if (!this.activo || senal.aborted) return;
      fallos++;
      this.conexion.set(fallos >= FALLOS_SIN_CONEXION ? 'sin conexión' : 'reconectando');
      await esperar(ESPERAS_RECONEXION_MS[Math.min(fallos - 1, ESPERAS_RECONEXION_MS.length - 1)], senal);
    }
  }

  private async leerFlujo(cuerpo: ReadableStream<Uint8Array>, senal: AbortSignal): Promise<void> {
    const lector = cuerpo.getReader();
    const decodificador = new TextDecoder();
    let resto = '';
    try {
      while (!senal.aborted) {
        const { done, value } = await lector.read();
        if (done) return;
        const r = analizarSse(resto, decodificador.decode(value, { stream: true }));
        resto = r.resto;
        for (const evento of r.eventos) {
          const version = versionDeEvento(evento);
          if (version !== null) this.alRecibirVersion(version);
        }
      }
    } finally {
      lector.cancel().catch(() => undefined);
    }
  }
}

function esperar(ms: number, senal: AbortSignal): Promise<void> {
  return new Promise((resolver) => {
    const id = setTimeout(resolver, ms);
    senal.addEventListener(
      'abort',
      () => {
        clearTimeout(id);
        resolver();
      },
      { once: true },
    );
  });
}
