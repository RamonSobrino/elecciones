import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Candidatura, Mesa, TipoPendiente } from '../modelo';
import { estaPendiente } from './calculos';
import { EnvioEntrada, TIPOS_EDICION } from './edicion';
import { PanelServicio } from './panel.servicio';

/** Cada cuánto se consulta el estado del envío y cuánto se espera como máximo. */
export const SONDEO_MS = 500;
export const SONDEO_MAXIMO_MS = 15000;

/** Qué se quiere editar: la mesa, su concejo y las candidaturas de cada escrutinio. */
export interface Solicitud {
  mesa: Mesa;
  concejo: string;
  tipo: TipoPendiente;
  candidaturasAutonomicas: Candidatura[];
  candidaturasMunicipales: Candidatura[];
}

export type ResultadoEnvio =
  | { estado: 'GUARDADO'; version: number | null }
  | { estado: 'RECHAZADO'; motivo: string }
  | { estado: 'ERROR'; motivo: string }
  /** El servidor lo aceptó pero no ha confirmado el guardado en el tiempo de espera. */
  | { estado: 'PENDIENTE' };

interface EstadoEnvio {
  estado: 'ACEPTADO' | 'GUARDADO' | 'RECHAZADO';
  motivo?: string | null;
  version?: number | null;
}

/** Mensaje de un error HTTP de la API (`{errores: [...]}`), tal cual lo manda el servidor. */
export function mensajeDeError(e: unknown): string {
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0) return 'No se pudo conectar con el servidor. Inténtalo de nuevo.';
    const errores = (e.error as { errores?: unknown } | null)?.errores;
    if (Array.isArray(errores) && errores.length) return errores.join(' ');
    if (e.status === 403) return 'Este usuario no tiene permiso para guardar datos.';
    return `El servidor respondió con un error (${e.status}).`;
  }
  return 'No se pudo guardar. Inténtalo de nuevo.';
}

@Injectable({ providedIn: 'root' })
export class EdicionServicio {
  private readonly http = inject(HttpClient);
  private readonly panel = inject(PanelServicio);

  /** Solicitud abierta (el formulario se muestra mientras no sea null). */
  readonly solicitud = signal<Solicitud | null>(null);
  /** Sube con cada guardado confirmado: las pantallas con datos propios (Pendientes) se recargan. */
  readonly guardados = signal(0);

  /** Abre el formulario para una mesa del panel, por su código (sin tipo: el primero que falte en la mesa). Devuelve false si no está en el panel. */
  abrir(codigo: string, tipo?: TipoPendiente): boolean {
    const p = this.panel.panel();
    if (!p) return false;
    for (const c of p.circunscripciones) {
      for (const co of c.concejos) {
        const mesa = co.mesas.find((m) => m.codigo === codigo);
        if (mesa) {
          this.solicitud.set({
            mesa,
            concejo: co.nombre,
            tipo: tipo ?? TIPOS_EDICION.find((t) => estaPendiente(mesa, t.valor))?.valor ?? 'ESCRUTINIO',
            candidaturasAutonomicas: [...p.candidaturas].sort((a, b) => a.orden - b.orden),
            candidaturasMunicipales: [...(co.candidaturasMunicipales ?? [])].sort((a, b) => a.orden - b.orden),
          });
          return true;
        }
      }
    }
    return false;
  }

  cerrar(): void {
    this.solicitud.set(null);
  }

  /** Envía el dato y espera a que el servidor lo guarde o lo rechace (máx. SONDEO_MAXIMO_MS). */
  async enviar(envio: EnvioEntrada): Promise<ResultadoEnvio> {
    try {
      await firstValueFrom(this.http.post(`${environment.urlApi}/envios`, envio));
    } catch (e) {
      return { estado: 'ERROR', motivo: mensajeDeError(e) };
    }
    const limite = Date.now() + SONDEO_MAXIMO_MS;
    let fallos = 0;
    while (true) {
      try {
        const r = await firstValueFrom(this.http.get<EstadoEnvio>(`${environment.urlApi}/envios/${envio.uuidCliente}/estado`));
        fallos = 0;
        if (r.estado === 'GUARDADO') {
          this.alGuardar();
          return { estado: 'GUARDADO', version: r.version ?? null };
        }
        if (r.estado === 'RECHAZADO') return { estado: 'RECHAZADO', motivo: r.motivo || 'El servidor rechazó el dato.' };
      } catch (e) {
        // Un 4xx (salvo 404, que aún puede no estar registrado) no se arregla esperando.
        if (e instanceof HttpErrorResponse && e.status >= 400 && e.status < 500 && e.status !== 404) {
          return { estado: 'ERROR', motivo: mensajeDeError(e) };
        }
        fallos++;
      }
      if (Date.now() + SONDEO_MS > limite || fallos >= 10) return { estado: 'PENDIENTE' };
      await new Promise((resolver) => setTimeout(resolver, SONDEO_MS));
    }
  }

  private alGuardar(): void {
    this.guardados.update((n) => n + 1);
    this.panel.pedirPanel();
  }
}
