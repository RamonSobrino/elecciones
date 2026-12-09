import { DBSchema, IDBPDatabase, openDB } from 'idb';
import type { AlmacenOperaciones } from './almacen-operaciones';
import { Operacion } from './modelos-jornada';

interface EsquemaBd extends DBSchema {
  operaciones: { key: string; value: Operacion };
}

/** Operaciones de jornada en IndexedDB. Base propia: no toca las de envíos ni fotos. */
export class AlmacenOperacionesIndexedDb implements AlmacenOperaciones {
  private bd?: Promise<IDBPDatabase<EsquemaBd>>;

  private abrir(): Promise<IDBPDatabase<EsquemaBd>> {
    this.bd ??= openDB<EsquemaBd>('interventores-jornada', 1, {
      upgrade(bd) {
        bd.createObjectStore('operaciones', { keyPath: 'uuidCliente' });
      },
    });
    return this.bd;
  }

  async guardar(operacion: Operacion): Promise<void> {
    await (await this.abrir()).put('operaciones', operacion);
  }

  async listar(): Promise<Operacion[]> {
    const todas = await (await this.abrir()).getAll('operaciones');
    return todas.sort((a, b) => a.secuencia - b.secuencia);
  }
}
