import { Injectable, InjectionToken, computed, inject, signal } from '@angular/core';
import { DatosEnvio, Envio } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from './almacen-envios';
import { CANAL_ENVIO } from './canal-envio';
import { nuevoUuid } from '../nucleo/uuid';

/** Reloj inyectable (ms desde 1970) para poder probar la espera exponencial. */
export const RELOJ = new InjectionToken<() => number>('RELOJ', { providedIn: 'root', factory: () => () => Date.now() });

const ESPERA_BASE_MS = 2_000;
const ESPERA_MAXIMA_MS = 5 * 60_000;

/** Espera exponencial con tope: 2 s, 4 s, 8 s... hasta 5 min. */
export function esperaMs(intentos: number): number {
  return Math.min(ESPERA_BASE_MS * 2 ** Math.max(0, intentos - 1), ESPERA_MAXIMA_MS);
}

/**
 * Cola de envíos con almacén local. Cada envío se guarda primero en el móvil y después se intenta
 * mandar, de uno en uno y en orden de creación, por el CanalEnvio. No sabe nada de HTTP ni de Kafka.
 * Quien la use decide cuándo llamar a procesar() (ver DisparadoresCola).
 */
@Injectable({ providedIn: 'root' })
export class ColaEnvios {
  private readonly almacen = inject(ALMACEN_ENVIOS);
  private readonly canal = inject(CANAL_ENVIO);
  private readonly ahora = inject(RELOJ);

  private readonly _envios = signal<Envio[]>([]);
  /** Todos los envíos, en orden de creación. */
  readonly envios = this._envios.asReadonly();
  readonly pendientes = computed(() => this._envios().filter((e) => e.estado === 'pendiente'));
  /** El servidor pidió volver a entrar: los pendientes se conservan hasta que haya sesión. */
  readonly sesionCaducada = signal(false);
  readonly enviando = signal(false);
  /** Sube cada vez que el servidor rechaza un envío: quien lo vea debería refrescar /mis-mesas. */
  readonly rechazos = signal(0);

  private enCurso: Promise<void> | null = null;

  /** Carga el almacén en memoria (al arrancar). */
  async cargar(): Promise<void> {
    this._envios.set(await this.almacen.listar());
  }

  /** Guarda el envío en local como pendiente. Cuando esto termina, el envío ya no se pierde. */
  async encolar(datos: DatosEnvio): Promise<Envio> {
    const existentes = await this.almacen.listar();
    const envio: Envio = {
      ...datos,
      uuidCliente: nuevoUuid(),
      creadoEnMovil: new Date(this.ahora()).toISOString(),
      secuencia: existentes.reduce((m, e) => Math.max(m, e.secuencia), 0) + 1,
      estado: 'pendiente',
      intentos: 0,
    };
    await this.almacen.guardar(envio);
    this._envios.set([...existentes, envio]);
    return envio;
  }

  /** Intenta enviar los pendientes. Si ya hay una pasada en marcha, espera a que termine. */
  procesar(opciones: { forzar?: boolean } = {}): Promise<void> {
    this.enCurso ??= this.pasada(opciones.forzar ?? false).finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  /** Tras volver a entrar: levanta el aviso y reintenta enseguida. */
  sesionRenovada(): Promise<void> {
    this.sesionCaducada.set(false);
    return this.procesar({ forzar: true });
  }

  private async pasada(forzar: boolean): Promise<void> {
    this.enviando.set(true);
    try {
      const todos = await this.almacen.listar();
      this._envios.set(todos);
      let redCaida = false;
      for (const envio of todos.filter((e) => e.estado === 'pendiente')) {
        if (!forzar && envio.proximoIntento && envio.proximoIntento > this.ahora()) break;

        let respuesta;
        try {
          respuesta = await this.canal.enviar(envio);
        } catch (e) {
          respuesta = { resultado: 'reintentar' as const, motivo: e instanceof Error ? e.message : 'Error inesperado.' };
        }

        if (respuesta.resultado === 'enviado') {
          await this.marcarEnviado(envio, respuesta.version);
        } else if (respuesta.resultado === 'aceptado') {
          await this.marcarAceptado(envio);
        } else if (respuesta.resultado === 'rechazado') {
          // Los datos no se aceptarán nunca tal cual: no se reintenta. La persona decide si corrige.
          await this.actualizar({ ...envio, estado: 'rechazado', errores: respuesta.errores, proximoIntento: undefined });
          this.rechazos.update((n) => n + 1);
        } else if (respuesta.resultado === 'sesion-caducada') {
          this.sesionCaducada.set(true);
          break; // se conserva pendiente; sin sesión no tiene sentido seguir
        } else {
          const intentos = envio.intentos + 1;
          await this.actualizar({
            ...envio,
            intentos,
            ultimoError: respuesta.motivo,
            proximoIntento: this.ahora() + esperaMs(intentos),
          });
          redCaida = true;
          break; // sin red o servidor caído: se respeta el orden y se espera
        }
      }
      if (!this.sesionCaducada() && !redCaida) await this.consultarAceptados();
    } finally {
      this.enviando.set(false);
    }
  }

  /** Pregunta al canal por los envíos aceptados (202) hasta que queden guardados o rechazados. */
  private async consultarAceptados(): Promise<void> {
    if (!this.canal.consultarEstado) return;
    for (const envio of (await this.almacen.listar()).filter((e) => e.estado === 'aceptado')) {
      let r;
      try {
        r = await this.canal.consultarEstado(envio.uuidCliente);
      } catch {
        return; // fallo temporal: se vuelve a preguntar en la próxima pasada
      }
      if (r.resultado === 'enviado') await this.marcarEnviado(envio, r.version);
      else if (r.resultado === 'rechazado') {
        await this.actualizar({ ...envio, estado: 'rechazado', errores: r.errores });
        this.rechazos.update((n) => n + 1);
      } else if (r.resultado === 'sesion-caducada') {
        this.sesionCaducada.set(true);
        return;
      } else if (r.resultado === 'reintentar') return;
      // 'aceptado': sigue en proceso (o el endpoint de estado aún no existe)
    }
  }

  private marcarEnviado(envio: Envio, version?: number): Promise<void> {
    return this.actualizar({
      ...envio,
      estado: 'enviado',
      version,
      enviadoEn: new Date(this.ahora()).toISOString(),
      errores: undefined,
      ultimoError: undefined,
      proximoIntento: undefined,
    });
  }

  private marcarAceptado(envio: Envio): Promise<void> {
    return this.actualizar({ ...envio, estado: 'aceptado', ultimoError: undefined, proximoIntento: undefined });
  }

  private async actualizar(envio: Envio): Promise<void> {
    await this.almacen.guardar(envio);
    this._envios.update((lista) => lista.map((e) => (e.uuidCliente === envio.uuidCliente ? envio : e)));
  }
}
