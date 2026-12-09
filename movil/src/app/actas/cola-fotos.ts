import { Injectable, Injector, inject, signal } from '@angular/core';
import { RELOJ, esperaMs } from '../envios/cola-envios';
import { nuevoUuid } from '../nucleo/uuid';
import { Sesion } from '../nucleo/sesion';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { ALMACEN_FOTOS } from './almacen-fotos';
import { CANAL_FOTOS } from './canal-fotos';
import { comprimirFoto } from './compresion';
import { FotoActa, RespuestaFoto, TipoFoto, fotosContadas, limiteFotos } from './modelos-actas';

/** Intentos tras los que una foto de incidencia deja de esperar a que la incidencia exista en el servidor. */
export const MAX_ESPERAS_INCIDENCIA = 8;

/** Datos extra de una foto: la incidencia a la que pertenece o la descripción de «otro documento». */
export interface ExtraFoto {
  incidencia?: string;
  descripcion?: string;
}

/** Convierte un archivo en JPEG comprimido; inyectable para probar sin canvas. */
export type Compresor = (archivo: Blob) => Promise<{ blob: Blob; ancho: number; alto: number }>;

/**
 * Cola de fotos de actas, independiente de la de envíos (una foto grande no retrasa los datos).
 * Guarda primero en IndexedDB y sube de una en una, en orden, con espera exponencial ante fallos temporales.
 */
@Injectable({ providedIn: 'root' })
export class ColaFotos {
  private readonly almacen = inject(ALMACEN_FOTOS);
  private readonly canal = inject(CANAL_FOTOS);
  private readonly ahora = inject(RELOJ);
  private readonly sesion = inject(Sesion);
  private readonly injector = inject(Injector);

  /** Cambiable en pruebas. */
  compresor: Compresor = comprimirFoto;

  private readonly _fotos = signal<FotoActa[]>([]);
  /** Todas las fotos guardadas en este móvil, en orden de creación. */
  readonly fotos = this._fotos.asReadonly();
  readonly sesionCaducada = signal(false);
  readonly subiendo = signal(false);
  /** Sube cada vez que una foto llega al servidor: quien lo vea puede refrescar /mis-mesas. */
  readonly subidas = signal(0);

  private enCurso: Promise<void> | null = null;

  async cargar(): Promise<void> {
    this._fotos.set(await this.almacen.listar());
  }

  /** Fotos de esta persona para una mesa y tipo. */
  deMesa(mesa: string, tipo: TipoFoto, incidencia?: string): FotoActa[] {
    const usuario = this.sesion.nombre();
    return this._fotos().filter(
      (f) => f.mesa === mesa && f.tipo === tipo && f.usuario === usuario && (incidencia === undefined || f.incidencia === incidencia),
    );
  }

  /** Cuántas fotos cuentan para el límite de 6. */
  contadas(mesa: string, tipo: TipoFoto, enServidor: number, incidencia?: string): number {
    return fotosContadas(enServidor, this.deMesa(mesa, tipo, incidencia));
  }

  /** Comprime, guarda en local como pendiente y arranca la subida. Lanza Error con un texto para la persona. */
  async anadir(archivo: Blob, mesa: string, tipo: TipoFoto, enServidor: number, extra: ExtraFoto = {}): Promise<FotoActa> {
    const limite = limiteFotos(tipo);
    if (this.contadas(mesa, tipo, enServidor, extra.incidencia) >= limite) {
      throw new Error(`Ya hay ${limite} fotos. No se pueden añadir más.`);
    }
    const r = await this.compresor(archivo);
    const todas = await this.almacen.listar();
    const foto: FotoActa = {
      uuidCliente: nuevoUuid(),
      mesa,
      tipo,
      usuario: this.sesion.nombre(),
      ...(extra.incidencia ? { incidencia: extra.incidencia } : {}),
      ...(extra.descripcion ? { descripcion: extra.descripcion } : {}),
      blob: r.blob,
      bytes: r.blob.size,
      ancho: r.ancho,
      alto: r.alto,
      creadaEnMovil: new Date(this.ahora()).toISOString(),
      secuencia: todas.reduce((m, f) => Math.max(m, f.secuencia), 0) + 1,
      estado: 'pendiente',
      intentos: 0,
    };
    await this.almacen.guardar(foto);
    this._fotos.set([...todas, foto]);
    void this.procesar({ forzar: true });
    return foto;
  }

  procesar(opciones: { forzar?: boolean } = {}): Promise<void> {
    this.enCurso ??= this.pasada(opciones.forzar ?? false).finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  sesionRenovada(): Promise<void> {
    this.sesionCaducada.set(false);
    return this.procesar({ forzar: true });
  }

  /** Vuelve a intentar una foto en error (p. ej. tras corregir algo en el servidor). */
  async reintentar(uuid: string): Promise<void> {
    const f = (await this.almacen.listar()).find((x) => x.uuidCliente === uuid);
    if (!f || f.estado !== 'error') return;
    await this.actualizar({ ...f, estado: 'pendiente', errores: undefined, ultimoError: undefined, proximoIntento: undefined, intentos: 0 });
    void this.procesar({ forzar: true });
  }

  /** Quita la copia del móvil. Solo si ya está subida (para ahorrar espacio) o si falló definitivamente. */
  async quitar(uuid: string): Promise<void> {
    const f = this._fotos().find((x) => x.uuidCliente === uuid);
    if (!f || f.estado === 'pendiente') return;
    await this.almacen.borrar(uuid);
    this._fotos.update((l) => l.filter((x) => x.uuidCliente !== uuid));
  }

  private async pasada(forzar: boolean): Promise<void> {
    this.subiendo.set(true);
    try {
      const todas = await this.almacen.listar();
      this._fotos.set(todas);
      for (const foto of todas.filter((f) => f.estado === 'pendiente')) {
        if (!forzar && foto.proximoIntento && foto.proximoIntento > this.ahora()) break;
        // La foto de una incidencia espera a que la incidencia esté guardada en el servidor.
        if (foto.incidencia) {
          const estadoInc = this.injector.get(ColaOperaciones).estadoIncidencia(foto.incidencia);
          if (estadoInc === 'pendiente') continue;
          if (estadoInc === 'rechazado') {
            await this.actualizar({ ...foto, estado: 'error', errores: ['La incidencia no se pudo guardar, así que la foto no se sube.'], proximoIntento: undefined });
            continue;
          }
        }
        let r: RespuestaFoto;
        try {
          r = await this.canal.subir(foto);
        } catch (e) {
          r = { resultado: 'reintentar', motivo: e instanceof Error ? e.message : 'Error inesperado.' };
        }
        if (r.resultado === 'subida') {
          await this.actualizar({
            ...foto,
            estado: 'subida',
            subidaEn: new Date(this.ahora()).toISOString(),
            errores: undefined,
            ultimoError: undefined,
            proximoIntento: undefined,
          });
          this.subidas.update((n) => n + 1);
        } else if (r.resultado === 'rechazada' && foto.incidencia && (r.estado === 404 || r.estado === 422) && foto.intentos + 1 < MAX_ESPERAS_INCIDENCIA) {
          // Puede que la incidencia aún no exista en el servidor: se reintenta más tarde sin bloquear el resto.
          await this.actualizar({ ...foto, intentos: foto.intentos + 1, ultimoError: 'Esperando a que la incidencia llegue al servidor.' });
        } else if (r.resultado === 'rechazada') {
          await this.actualizar({ ...foto, estado: 'error', errores: r.errores, proximoIntento: undefined });
        } else if (r.resultado === 'sesion-caducada') {
          this.sesionCaducada.set(true);
          break;
        } else {
          const intentos = foto.intentos + 1;
          await this.actualizar({ ...foto, intentos, ultimoError: r.motivo, proximoIntento: this.ahora() + esperaMs(intentos) });
          break; // sin red o servidor caído: se espera
        }
      }
    } finally {
      this.subiendo.set(false);
    }
  }

  private async actualizar(foto: FotoActa): Promise<void> {
    await this.almacen.guardar(foto);
    this._fotos.update((l) => l.map((f) => (f.uuidCliente === foto.uuidCliente ? foto : f)));
  }
}
