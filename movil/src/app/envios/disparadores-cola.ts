import { Injectable, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { ApiServidor } from '../nucleo/api-servidor';
import { selectorServidor } from '../nucleo/servidor-activo';
import { ColaFotos } from '../actas/cola-fotos';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { ColaEnvios } from './cola-envios';

const PERIODO_MS = 60_000;

/** Decide cuándo reintentar la cola: al arrancar, al volver la red, al volver a primer plano y cada 60 s. */
@Injectable({ providedIn: 'root' })
export class DisparadoresCola {
  private readonly cola = inject(ColaEnvios);
  private readonly fotos = inject(ColaFotos);
  private readonly operaciones = inject(ColaOperaciones);
  private readonly api = inject(ApiServidor);
  /** Hay conexión según el sistema (no garantiza que el servidor responda). */
  readonly enLinea = signal(true);
  private arrancado = false;

  async arrancar(): Promise<void> {
    if (this.arrancado) return;
    this.arrancado = true;

    try {
      await this.cola.cargar();
    } catch (e) {
      console.error('No se pudo leer el almacén local de envíos', e);
    }
    try {
      await this.operaciones.cargar();
    } catch (e) {
      console.error('No se pudo leer el almacén local de constitución e incidencias', e);
    }
    try {
      await this.fotos.cargar();
    } catch (e) {
      console.error('No se pudo leer el almacén local de fotos', e);
    }
    try {
      await navigator.storage?.persist?.(); // pide que el sistema no borre los datos locales
    } catch {
      /* opcional */
    }

    try {
      this.enLinea.set((await Network.getStatus()).connected);
      // En web, el plugin de red escucha los eventos online/offline del navegador.
      await Network.addListener('networkStatusChange', (estado) => {
        this.enLinea.set(estado.connected);
        if (estado.connected) void this.elegirYProcesar();
      });
    } catch {
      /* sin plugin: quedan los eventos del navegador */
    }
    window.addEventListener('online', () => {
      this.enLinea.set(true);
      void this.procesarTodo();
    });
    window.addEventListener('offline', () => this.enLinea.set(false));

    if (Capacitor.isNativePlatform()) {
      await App.addListener('appStateChange', (estado) => {
        if (estado.isActive) {
          void this.elegirYProcesar();
          void this.api.refrescar();
        }
      });
    } else {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          void this.procesarTodo();
          void this.api.refrescar();
        }
      });
    }

    setInterval(() => void this.procesarTodo(), PERIODO_MS);
    void this.elegirYProcesar();
  }

  private async procesarTodo(): Promise<void> {
    // Las incidencias van antes que sus fotos: la foto espera a que la incidencia esté en el servidor.
    const envios = this.cola.procesar();
    await this.operaciones.procesar();
    void this.fotos.procesar();
    await envios;
  }

  /** Antes de vaciar la cola, la app nativa elige el servidor (los envíos pendientes salen por el activo). */
  private async elegirYProcesar(): Promise<void> {
    if (Capacitor.isNativePlatform()) await selectorServidor.elegir();
    void this.procesarTodo();
    void this.api.refrescar();
  }
}
