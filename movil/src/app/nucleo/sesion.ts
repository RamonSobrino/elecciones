import { Injectable, computed, signal } from '@angular/core';

interface SesionGuardada {
  token: string;
  nombre: string;
}

const CLAVE = 'interventores.sesion';

/** Sesión del interventor. Se guarda en el almacenamiento local para sobrevivir a cerrar la app. */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly datos = signal<SesionGuardada | null>(this.leer());
  /** El servidor rechazó el token: hay que volver a entrar (los envíos pendientes se conservan). */
  readonly caducada = signal(false);

  readonly nombre = computed(() => this.datos()?.nombre ?? '');
  readonly activa = computed(() => this.datos() !== null && !this.caducada());

  token(): string | null {
    return this.datos()?.token ?? null;
  }

  iniciar(token: string, nombre: string): void {
    const s = { token, nombre };
    this.datos.set(s);
    this.caducada.set(false);
    try {
      localStorage.setItem(CLAVE, JSON.stringify(s));
    } catch {
      /* sin almacenamiento: la sesión dura lo que dure la app */
    }
  }

  marcarCaducada(): void {
    this.caducada.set(true);
  }

  cerrar(): void {
    this.datos.set(null);
    this.caducada.set(false);
    try {
      localStorage.removeItem(CLAVE);
    } catch {
      /* nada */
    }
  }

  private leer(): SesionGuardada | null {
    try {
      const s = JSON.parse(localStorage.getItem(CLAVE) ?? 'null');
      return s?.token && s?.nombre ? s : null;
    } catch {
      return null;
    }
  }
}
