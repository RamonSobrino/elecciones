import { InjectionToken } from '@angular/core';
import { Envio, RespuestaCanal } from '../dominio/modelos';

/**
 * Por dónde sale un envío hacia el servidor central. La cola de envíos y las pantallas solo conocen
 * esta interfaz, de modo que se puede sustituir el canal (por ejemplo, una pasarela que publique en Kafka)
 * cambiando únicamente el proveedor de CANAL_ENVIO en app.config.ts.
 *
 * Contrato: enviar() no lanza errores; traduce todo a una RespuestaCanal
 * (si lanzara, la cola lo trata como "reintentar").
 *  - enviado: el servidor guardó el envío (la versión puede no venir); un duplicado también cuenta como enviado.
 *  - aceptado: recibido pero aún sin guardar (202); la cola preguntará después con consultarEstado().
 *  - rechazado: datos que nunca serán válidos; no se reintenta.
 *  - sesion-caducada: hay que volver a entrar; el envío se conserva pendiente.
 *  - reintentar: fallo temporal (sin red, servidor caído...).
 */
export interface CanalEnvio {
  enviar(envio: Envio): Promise<RespuestaCanal>;
  /**
   * Opcional. Para canales asíncronos (el servidor responde 202): consulta en qué quedó un envío aceptado.
   * Devuelve 'enviado' (guardado), 'rechazado', o 'aceptado' si sigue en proceso o el servicio de estado aún no existe.
   */
  consultarEstado?(uuidCliente: string): Promise<RespuestaCanal>;
}

export const CANAL_ENVIO = new InjectionToken<CanalEnvio>('CANAL_ENVIO');
