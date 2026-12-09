import { Injectable, computed, inject, signal } from '@angular/core';
import { RELOJ, esperaMs } from '../envios/cola-envios';
import { nuevoUuid } from '../nucleo/uuid';
import { Sesion } from '../nucleo/sesion';
import { ALMACEN_OPERACIONES } from './almacen-operaciones';
import { CANAL_OPERACIONES } from './canal-operaciones';
import { DatosConstitucion, DatosIncidencia, Operacion, OperacionConstitucion, OperacionIncidencia, RespuestaOperacion } from './modelos-jornada';

/**
 * Cola de constitución de mesa e incidencias, hermana de ColaEnvios (distinta ruta, sin Kafka ni 202).
 * Guarda primero en IndexedDB y envía de una en una, en orden, con el mismo uuidCliente en cada reintento
 * y espera exponencial ante fallos temporales. Un 4xx (409 incluido) es definitivo.
 */
@Injectable({ providedIn: 'root' })
export class ColaOperaciones {
  private readonly almacen = inject(ALMACEN_OPERACIONES);
  private readonly canal = inject(CANAL_OPERACIONES);
  private readonly ahora = inject(RELOJ);
  private readonly sesion = inject(Sesion);

  private readonly _operaciones = signal<Operacion[]>([]);
  /** Todas las operaciones guardadas en este móvil, en orden de creación. */
  readonly operaciones = this._operaciones.asReadonly();
  readonly pendientes = computed(() => this._operaciones().filter((o) => o.estado === 'pendiente'));
  readonly sesionCaducada = signal(false);
  readonly enviando = signal(false);
  /** Sube cada vez que el servidor rechaza una operación: conviene refrescar /mis-mesas (p. ej. 409). */
  readonly rechazos = signal(0);
  /** Sube cada vez que una operación llega al servidor: conviene refrescar /mis-mesas y /mis-incidencias. */
  readonly enviadas = signal(0);

  private enCurso: Promise<void> | null = null;

  async cargar(): Promise<void> {
    this._operaciones.set(await this.almacen.listar());
  }

  /** Guarda la constitución en local como pendiente; cuando esto termina, ya no se pierde. */
  encolarConstitucion(datos: DatosConstitucion): Promise<OperacionConstitucion> {
    return this.encolar<OperacionConstitucion>({ ...datos, clase: 'CONSTITUCION' });
  }

  /** Guarda la incidencia en local como pendiente. El uuid se puede usar enseguida para ligar fotos. */
  encolarIncidencia(datos: DatosIncidencia): Promise<OperacionIncidencia> {
    return this.encolar<OperacionIncidencia>({ ...datos, clase: 'INCIDENCIA' });
  }

  private async encolar<T extends Operacion>(parcial: Omit<T, 'uuidCliente' | 'creadoEnMovil' | 'secuencia' | 'usuario' | 'estado' | 'intentos'>): Promise<T> {
    const existentes = await this.almacen.listar();
    const op = {
      ...parcial,
      uuidCliente: nuevoUuid(),
      creadoEnMovil: new Date(this.ahora()).toISOString(),
      secuencia: existentes.reduce((m, o) => Math.max(m, o.secuencia), 0) + 1,
      usuario: this.sesion.nombre(),
      estado: 'pendiente',
      intentos: 0,
    } as unknown as T;
    await this.almacen.guardar(op);
    this._operaciones.set([...existentes, op]);
    return op;
  }

  /** Última constitución de esta mesa guardada en este móvil por esta persona. */
  ultimaConstitucion(mesa: string): OperacionConstitucion | undefined {
    const usuario = this.sesion.nombre();
    const lista = this._operaciones().filter((o): o is OperacionConstitucion => o.clase === 'CONSTITUCION' && o.mesa === mesa && o.usuario === usuario);
    return lista[lista.length - 1];
  }

  /** Incidencias de esta mesa guardadas en este móvil por esta persona. */
  incidenciasDe(mesa: string): OperacionIncidencia[] {
    const usuario = this.sesion.nombre();
    return this._operaciones().filter((o): o is OperacionIncidencia => o.clase === 'INCIDENCIA' && o.mesa === mesa && o.usuario === usuario);
  }

  /** Estado local de una incidencia (undefined si este móvil no la conoce). Lo usa la cola de fotos. */
  estadoIncidencia(uuid: string): Operacion['estado'] | undefined {
    return this._operaciones().find((o) => o.clase === 'INCIDENCIA' && o.uuidCliente === uuid)?.estado;
  }

  procesar(opciones: { forzar?: boolean } = {}): Promise<void> {
    this.enCurso ??= this.pasada(opciones.forzar ?? false).finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  sesionRenovada(): Promise<void> {
    this.sesionCaducada.set(false);
    return this.procesar({ forzar: true });
  }

  private async pasada(forzar: boolean): Promise<void> {
    this.enviando.set(true);
    try {
      const todas = await this.almacen.listar();
      this._operaciones.set(todas);
      for (const op of todas.filter((o) => o.estado === 'pendiente')) {
        if (!forzar && op.proximoIntento && op.proximoIntento > this.ahora()) break;
        let r: RespuestaOperacion;
        try {
          r = await this.canal.enviar(op);
        } catch (e) {
          r = { resultado: 'reintentar', motivo: e instanceof Error ? e.message : 'Error inesperado.' };
        }
        if (r.resultado === 'enviado') {
          await this.actualizar({
            ...op,
            estado: 'enviado',
            enviadoEn: new Date(this.ahora()).toISOString(),
            errores: undefined,
            estadoHttp: undefined,
            ultimoError: undefined,
            proximoIntento: undefined,
          });
          this.enviadas.update((n) => n + 1);
        } else if (r.resultado === 'rechazado') {
          await this.actualizar({ ...op, estado: 'rechazado', errores: r.errores, estadoHttp: r.estado, proximoIntento: undefined });
          this.rechazos.update((n) => n + 1);
        } else if (r.resultado === 'sesion-caducada') {
          this.sesionCaducada.set(true);
          break;
        } else {
          const intentos = op.intentos + 1;
          await this.actualizar({ ...op, intentos, ultimoError: r.motivo, proximoIntento: this.ahora() + esperaMs(intentos) });
          break; // sin red o servidor caído: se respeta el orden y se espera
        }
      }
    } finally {
      this.enviando.set(false);
    }
  }

  private async actualizar(op: Operacion): Promise<void> {
    await this.almacen.guardar(op);
    this._operaciones.update((l) => l.map((o) => (o.uuidCliente === op.uuidCliente ? op : o)));
  }
}
