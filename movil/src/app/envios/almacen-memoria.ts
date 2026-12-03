import { Envio } from '../dominio/modelos';
import { AlmacenEnvios } from './almacen-envios';

/** Almacén en memoria: para pruebas. No sobrevive a cerrar la app. */
export class AlmacenMemoria implements AlmacenEnvios {
  private readonly datos = new Map<string, Envio>();

  async guardar(envio: Envio): Promise<void> {
    this.datos.set(envio.uuidCliente, structuredClone(envio));
  }

  async listar(): Promise<Envio[]> {
    return [...this.datos.values()].map((e) => structuredClone(e)).sort((a, b) => a.secuencia - b.secuencia);
  }
}
