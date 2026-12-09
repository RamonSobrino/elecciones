import { InjectionToken } from '@angular/core';
import { AlmacenOperacionesIndexedDb } from './almacen-operaciones-indexeddb';
import { Operacion } from './modelos-jornada';

/** Almacén local y duradero de constituciones e incidencias pendientes o ya enviadas. */
export interface AlmacenOperaciones {
  /** Crea o sustituye una operación (la clave es uuidCliente). */
  guardar(operacion: Operacion): Promise<void>;
  /** Todas, ordenadas por secuencia (orden de creación). */
  listar(): Promise<Operacion[]>;
}

/** Por defecto IndexedDB; las pruebas ponen AlmacenOperacionesMemoria. */
export const ALMACEN_OPERACIONES = new InjectionToken<AlmacenOperaciones>('ALMACEN_OPERACIONES', {
  providedIn: 'root',
  factory: () => new AlmacenOperacionesIndexedDb(),
});
