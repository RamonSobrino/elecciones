import { DBSchema, IDBPDatabase, openDB } from 'idb';
import { Envio } from '../dominio/modelos';
import { AlmacenEnvios } from './almacen-envios';

interface EsquemaBd extends DBSchema {
  envios: { key: string; value: Envio };
}

/** Almacén en IndexedDB: funciona en navegadores y dentro del WebView de Capacitor. */
export class AlmacenIndexedDb implements AlmacenEnvios {
  private bd?: Promise<IDBPDatabase<EsquemaBd>>;

  private abrir(): Promise<IDBPDatabase<EsquemaBd>> {
    this.bd ??= openDB<EsquemaBd>('interventores', 1, {
      upgrade(bd) {
        bd.createObjectStore('envios', { keyPath: 'uuidCliente' });
      },
    });
    return this.bd;
  }

  async guardar(envio: Envio): Promise<void> {
    const bd = await this.abrir();
    await bd.put('envios', envio);
  }

  async listar(): Promise<Envio[]> {
    const bd = await this.abrir();
    const todos = await bd.getAll('envios');
    return todos.sort((a, b) => a.secuencia - b.secuencia);
  }
}
