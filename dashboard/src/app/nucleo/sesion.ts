import { Injectable, computed, signal } from '@angular/core';

interface SesionGuardada {
  token: string;
  nombre: string;
}

const CLAVE = 'dashboard.sesion';

/** Sesión de coordinación. El token vive en sessionStorage: se pierde al cerrar la pestaña. */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly datos = signal<SesionGuardada | null>(this.leer());

  readonly nombre = computed(() => this.datos()?.nombre ?? '');
  readonly activa = computed(() => this.datos() !== null);

  token(): string | null {
    return this.datos()?.token ?? null;
  }

  iniciar(token: string, nombre: string): void {
    const s = { token, nombre };
    this.datos.set(s);
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(s));
    } catch {
      /* sin almacenamiento: la sesión dura lo que dure la pestaña */
    }
  }

  cerrar(): void {
    this.datos.set(null);
    try {
      sessionStorage.removeItem(CLAVE);
    } catch {
      /* nada */
    }
  }

  private leer(): SesionGuardada | null {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
      return s?.token && s?.nombre ? s : null;
    } catch {
      return null;
    }
  }
}
