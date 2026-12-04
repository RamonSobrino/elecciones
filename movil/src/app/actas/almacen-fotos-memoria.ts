import type { AlmacenFotos } from './almacen-fotos';
import { FotoActa } from './modelos-actas';

/** Almacén en memoria: para pruebas. Copia el objeto (el blob se comparte: es inmutable). */
export class AlmacenFotosMemoria implements AlmacenFotos {
  private readonly datos = new Map<string, FotoActa>();

  async guardar(foto: FotoActa): Promise<void> {
    this.datos.set(foto.uuidCliente, { ...foto });
  }

  async listar(): Promise<FotoActa[]> {
    return [...this.datos.values()].map((f) => ({ ...f })).sort((a, b) => a.secuencia - b.secuencia);
  }

  async borrar(uuidCliente: string): Promise<void> {
    this.datos.delete(uuidCliente);
  }
}
