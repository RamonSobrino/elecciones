import { InjectionToken } from '@angular/core';
import { Envio } from '../dominio/modelos';

/** Almacén local y duradero de envíos. Lo que se guarda aquí sobrevive a cerrar la app. */
export interface AlmacenEnvios {
  /** Crea o sustituye un envío (la clave es uuidCliente). */
  guardar(envio: Envio): Promise<void>;
  /** Todos los envíos, ordenados por secuencia (orden de creación). */
  listar(): Promise<Envio[]>;
}

export const ALMACEN_ENVIOS = new InjectionToken<AlmacenEnvios>('ALMACEN_ENVIOS');
