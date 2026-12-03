import { Injectable, inject, signal } from '@angular/core';
import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { ApiServidor } from '../nucleo/api-servidor';
import { selectorServidor } from '../nucleo/servidor-activo';
import { ColaEnvios } from './cola-envios';

const PERIODO_MS = 60_000;

/** Decide cuándo reintentar la cola: al arrancar, al volver la red, al volver a primer plano y cada 60 s. */
@Injectable({ providedIn: 'root' })
export class DisparadoresCola {
  private readonly cola = inject(ColaEnvios);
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
      void this.cola.procesar();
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
          void this.cola.procesar();
          void this.api.refrescar();
        }
      });
    }

    setInterval(() => void this.cola.procesar(), PERIODO_MS);
    void this.elegirYProcesar();
  }

  /** Antes de vaciar la cola, la app nativa elige el servidor (los envíos pendientes salen por el activo). */
  private async elegirYProcesar(): Promise<void> {
    if (Capacitor.isNativePlatform()) await selectorServidor.elegir();
    void this.cola.procesar();
    void this.api.refrescar();
  }
}
