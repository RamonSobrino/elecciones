import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { urlServidor } from '../nucleo/configuracion';
import { Sesion } from '../nucleo/sesion';
import { Operacion, RespuestaOperacion } from './modelos-jornada';

/** Por dónde sale una operación de jornada. enviar() no lanza: traduce todo a una RespuestaOperacion. */
export interface CanalOperaciones {
  enviar(operacion: Operacion): Promise<RespuestaOperacion>;
}

/** Cuerpo de POST /constitucion o /incidencias: solo los campos del contrato. */
export function aPayloadOperacion(o: Operacion): Record<string, unknown> {
  if (o.clase === 'CONSTITUCION') {
    return {
      uuidCliente: o.uuidCliente,
      mesa: o.mesa,
      constituida: o.constituida,
      ...(o.constituida && o.hora ? { hora: o.hora } : {}),
      observaciones: o.observaciones ?? '',
      creadoEnMovil: o.creadoEnMovil,
    };
  }
  return {
    uuidCliente: o.uuidCliente,
    mesa: o.mesa,
    categoria: o.categoria,
    gravedad: o.gravedad,
    descripcion: o.descripcion,
    creadoEnMovil: o.creadoEnMovil,
  };
}

export const rutaOperacion = (o: Operacion): string => (o.clase === 'CONSTITUCION' ? '/constitucion' : '/incidencias');

@Injectable({ providedIn: 'root' })
export class CanalOperacionesHttp implements CanalOperaciones {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  async enviar(o: Operacion): Promise<RespuestaOperacion> {
    const token = this.sesion.token();
    if (!token) return { resultado: 'sesion-caducada' };
    try {
      // 201 (nueva) y 200 (reintento idempotente) cuentan igual.
      await firstValueFrom(this.http.post(`${urlServidor()}${rutaOperacion(o)}`, aPayloadOperacion(o), { headers: { Authorization: `Bearer ${token}` } }));
      return { resultado: 'enviado' };
    } catch (e) {
      return traducirErrorOperacion(e);
    }
  }
}

const MOTIVO_409 = 'Coordinación ya fijó este dato o el envío no coincide con uno anterior. Ya no se puede modificar desde la app.';

/** 401 = volver a entrar; sin red, 5xx, 408 y 429 = reintentar; el resto de 4xx = rechazo definitivo (409 = bloqueado). */
export function traducirErrorOperacion(e: unknown): RespuestaOperacion {
  if (!(e instanceof HttpErrorResponse)) return { resultado: 'reintentar', motivo: 'Error inesperado.' };
  if (e.status === 401) return { resultado: 'sesion-caducada' };
  if (e.status === 0) return { resultado: 'reintentar', motivo: 'Sin conexión con el servidor.' };
  if (e.status >= 500 || e.status === 408 || e.status === 429) {
    return { resultado: 'reintentar', motivo: `El servidor no pudo atender el envío (${e.status}).` };
  }
  const errores = e.error?.errores;
  return {
    resultado: 'rechazado',
    estado: e.status,
    errores:
      Array.isArray(errores) && errores.length
        ? errores.map(String)
        : [e.status === 409 ? MOTIVO_409 : `El servidor rechazó el envío (${e.status}).`],
  };
}

export const CANAL_OPERACIONES = new InjectionToken<CanalOperaciones>('CANAL_OPERACIONES', {
  providedIn: 'root',
  factory: () => inject(CanalOperacionesHttp),
});
