import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { urlServidor } from '../nucleo/configuracion';
import { Sesion } from '../nucleo/sesion';
import { FotoActa, RespuestaFoto } from './modelos-actas';

/** Por dónde sale una foto hacia el servidor. subir() no lanza: traduce todo a una RespuestaFoto. */
export interface CanalFotos {
  subir(foto: FotoActa): Promise<RespuestaFoto>;
}

@Injectable({ providedIn: 'root' })
export class CanalFotosHttp implements CanalFotos {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  /** POST /actas multipart. Va por HttpClient: aplica el interceptor que cambia entre túnel y red local. */
  async subir(foto: FotoActa): Promise<RespuestaFoto> {
    const token = this.sesion.token();
    if (!token) return { resultado: 'sesion-caducada' };
    const datos = new FormData();
    datos.append('uuidCliente', foto.uuidCliente);
    datos.append('mesa', foto.mesa);
    datos.append('tipo', foto.tipo);
    datos.append('creadoEnMovil', foto.creadaEnMovil);
    if (foto.incidencia) datos.append('incidencia', foto.incidencia);
    if (foto.descripcion) datos.append('descripcion', foto.descripcion);
    datos.append('foto', foto.blob, `${foto.uuidCliente}.jpg`);
    try {
      // 201 (nueva) y 200 (ya estaba: idempotente) cuentan igual.
      await firstValueFrom(this.http.post(`${urlServidor()}/actas`, datos, { headers: { Authorization: `Bearer ${token}` } }));
      return { resultado: 'subida' };
    } catch (e) {
      return traducirErrorFoto(e);
    }
  }
}

const MOTIVOS: Record<number, string> = {
  403: 'No tienes permiso para subir fotos de esta mesa.',
  404: 'El servidor no conoce esta mesa.',
  413: 'La foto pesa demasiado (máximo 8 MB).',
  415: 'El servidor no admite este formato de imagen.',
  422: 'El servidor no aceptó la foto (límite de fotos alcanzado o datos no válidos).',
};

/** 401 = volver a entrar; sin red, 5xx, 408 y 429 = reintentar; el resto de 4xx = error definitivo con el motivo del servidor. */
export function traducirErrorFoto(e: unknown): RespuestaFoto {
  if (!(e instanceof HttpErrorResponse)) return { resultado: 'reintentar', motivo: 'Error inesperado.' };
  if (e.status === 401) return { resultado: 'sesion-caducada' };
  if (e.status === 0) return { resultado: 'reintentar', motivo: 'Sin conexión con el servidor.' };
  if (e.status >= 500 || e.status === 408 || e.status === 429) {
    return { resultado: 'reintentar', motivo: `El servidor no pudo atender la foto (${e.status}).` };
  }
  const errores = e.error?.errores;
  return {
    resultado: 'rechazada',
    estado: e.status,
    errores:
      Array.isArray(errores) && errores.length
        ? errores.map(String)
        : [MOTIVOS[e.status] ?? `El servidor rechazó la foto (${e.status}).`],
  };
}

export const CANAL_FOTOS = new InjectionToken<CanalFotos>('CANAL_FOTOS', {
  providedIn: 'root',
  factory: () => inject(CanalFotosHttp),
});
