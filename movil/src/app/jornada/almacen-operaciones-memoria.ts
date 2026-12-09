import type { AlmacenOperaciones } from './almacen-operaciones';
import { Operacion } from './modelos-jornada';

/** Almacén en memoria: para pruebas. */
export class AlmacenOperacionesMemoria implements AlmacenOperaciones {
  private readonly datos = new Map<string, Operacion>();

  async guardar(operacion: Operacion): Promise<void> {
    this.datos.set(operacion.uuidCliente, structuredClone(operacion));
  }

  async listar(): Promise<Operacion[]> {
    return [...this.datos.values()].map((o) => structuredClone(o)).sort((a, b) => a.secuencia - b.secuencia);
  }
}
