import { DBSchema, IDBPDatabase, openDB } from 'idb';
import type { AlmacenFotos } from './almacen-fotos';
import { FotoActa } from './modelos-actas';

interface EsquemaBd extends DBSchema {
  fotos: { key: string; value: FotoActa };
}

/** Fotos en IndexedDB (los blobs no caben en localStorage). Base propia: no toca la de los envíos. */
export class AlmacenFotosIndexedDb implements AlmacenFotos {
  private bd?: Promise<IDBPDatabase<EsquemaBd>>;

  private abrir(): Promise<IDBPDatabase<EsquemaBd>> {
    this.bd ??= openDB<EsquemaBd>('interventores-actas', 1, {
      upgrade(bd) {
        bd.createObjectStore('fotos', { keyPath: 'uuidCliente' });
      },
    });
    return this.bd;
  }

  async guardar(foto: FotoActa): Promise<void> {
    await (await this.abrir()).put('fotos', foto);
  }

  async listar(): Promise<FotoActa[]> {
    const todas = await (await this.abrir()).getAll('fotos');
    return todas.sort((a, b) => a.secuencia - b.secuencia);
  }

  async borrar(uuidCliente: string): Promise<void> {
    await (await this.abrir()).delete('fotos', uuidCliente);
  }
}
