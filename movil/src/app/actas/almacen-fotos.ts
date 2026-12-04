import { InjectionToken } from '@angular/core';
import { AlmacenFotosIndexedDb } from './almacen-fotos-indexeddb';
import { FotoActa } from './modelos-actas';

/** Almacén local y duradero de fotos de actas (blob + metadatos). */
export interface AlmacenFotos {
  guardar(foto: FotoActa): Promise<void>;
  /** Todas, ordenadas por secuencia. */
  listar(): Promise<FotoActa[]>;
  borrar(uuidCliente: string): Promise<void>;
}

/** Por defecto IndexedDB; las pruebas ponen AlmacenFotosMemoria. */
export const ALMACEN_FOTOS = new InjectionToken<AlmacenFotos>('ALMACEN_FOTOS', {
  providedIn: 'root',
  factory: () => new AlmacenFotosIndexedDb(),
});
