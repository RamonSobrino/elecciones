import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Envio, RespuestaCanal } from '../dominio/modelos';
import { urlServidor } from '../nucleo/configuracion';
import { Sesion } from '../nucleo/sesion';
import { CanalEnvio } from './canal-envio';

/** Cuerpo de POST /envios: solo los campos del contrato, sin los datos locales de la cola. */
export function aPayload(e: Envio): Record<string, unknown> {
  return {
    uuidCliente: e.uuidCliente,
    mesa: e.mesa,
    tipo: e.tipo,
    votantes: e.votantes,
    votosBlancos: e.votosBlancos,
    votosNulos: e.votosNulos,
    votosCandidaturas: e.votosCandidaturas,
    observaciones: e.observaciones,
    creadoEnMovil: e.creadoEnMovil,
  };
}

/** Canal directo: POST /envios al servidor central por HTTP. */
@Injectable({ providedIn: 'root' })
export class CanalHttp implements CanalEnvio {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  async enviar(envio: Envio): Promise<RespuestaCanal> {
    const token = this.sesion.token();
    if (!token) return { resultado: 'sesion-caducada' };
    try {
      const r = await firstValueFrom(
        this.http.post<{ version?: number }>(`${urlServidor()}/envios`, aPayload(envio), {
          headers: { Authorization: `Bearer ${token}` },
          observe: 'response',
        }),
      );
      // 202: aceptado para procesar. 201 (nuevo) y 200 (duplicado): ya está guardado.
      if (r.status === 202) return { resultado: 'aceptado' };
      return { resultado: 'enviado', version: r.body?.version };
    } catch (e) {
      return this.traducirError(e);
    }
  }

  /** GET /envios/{uuid}/estado. Mientras el endpoint no exista (404) el envío sigue como aceptado. */
  async consultarEstado(uuidCliente: string): Promise<RespuestaCanal> {
    const token = this.sesion.token();
    if (!token) return { resultado: 'sesion-caducada' };
    try {
      const r = await firstValueFrom(
        this.http.get<{ estado: string; motivo?: string; errores?: string[]; version?: number }>(
          `${urlServidor()}/envios/${uuidCliente}/estado`,
          { headers: { Authorization: `Bearer ${token}` } },
        ),
      );
      if (r.estado === 'GUARDADO') return { resultado: 'enviado', version: r.version };
      if (r.estado === 'RECHAZADO') {
        const errores = r.errores?.length ? r.errores : [r.motivo ?? 'El servidor rechazó el envío.'];
        return { resultado: 'rechazado', errores };
      }
      return { resultado: 'aceptado' };
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 404) return { resultado: 'aceptado' };
      return this.traducirError(e);
    }
  }

  private traducirError(e: unknown): RespuestaCanal {
    {
      if (!(e instanceof HttpErrorResponse)) return { resultado: 'reintentar', motivo: 'Error inesperado.' };
      if (e.status === 401) return { resultado: 'sesion-caducada' };
      if (e.status === 0) return { resultado: 'reintentar', motivo: 'Sin conexión con el servidor.' };
      if (e.status >= 500 || e.status === 408 || e.status === 429) {
        return { resultado: 'reintentar', motivo: `El servidor no pudo atender el envío (${e.status}).` };
      }
      // 400, 403, 404, 409, 422...: el servidor lo ha entendido y no lo aceptará nunca tal cual.
      const errores = e.error?.errores;
      return {
        resultado: 'rechazado',
        errores:
          Array.isArray(errores) && errores.length ? errores : [`El servidor rechazó el envío (${e.status}).`],
      };
    }
  }
}
