import { Injectable, computed, signal } from '@angular/core';
import { Perfil } from '../dominio/modelos';

interface SesionGuardada {
  token: string;
  nombre: string;
  perfil?: Perfil;
  debeCambiarPassword?: boolean;
}

const CLAVE = 'interventores.sesion';

/** Sesión del interventor. Se guarda en el almacenamiento local para sobrevivir a cerrar la app. */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly datos = signal<SesionGuardada | null>(this.leer());
  /** El servidor rechazó el token: hay que volver a entrar (los envíos pendientes se conservan). */
  readonly caducada = signal(false);

  readonly nombre = computed(() => this.datos()?.nombre ?? '');
  /** Clave con la que se entró, solo en memoria: para precargar «clave actual» al cambiarla. */
  private claveEntrada = '';
  private usuario = '';
  /** Mensaje para la pantalla de entrada (p. ej. tras un fallo al volver a entrar). */
  readonly avisoEntrada = signal('');

  readonly perfil = computed<Perfil>(() => this.datos()?.perfil ?? 'INTERVENTOR');
  readonly esApoderado = computed(() => this.perfil() === 'APODERADO');
  readonly debeCambiarPassword = computed(() => this.datos()?.debeCambiarPassword === true);
  readonly activa = computed(() => this.datos() !== null && !this.caducada());

  token(): string | null {
    return this.datos()?.token ?? null;
  }

  iniciar(token: string, nombre: string, perfil: Perfil = 'INTERVENTOR', debeCambiarPassword = false, clave = '', usuario = ''): void {
    this.claveEntrada = clave;
    this.usuario = usuario;
    this.guardar({ token, nombre, perfil, debeCambiarPassword });
    this.caducada.set(false);
  }

  usuarioEntrada(): string {
    return this.usuario;
  }

  /** El servidor exige cambiar la clave (403): se vuelve a la pantalla de cambio. */
  exigirCambio(): void {
    const d = this.datos();
    if (d && !d.debeCambiarPassword) this.guardar({ ...d, debeCambiarPassword: true });
  }

  /** Clave con la que se acaba de entrar (vacía si la app se reinició desde entonces). */
  claveActual(): string {
    return this.claveEntrada;
  }

  passwordCambiada(): void {
    this.claveEntrada = '';
    const d = this.datos();
    if (d) this.guardar({ ...d, debeCambiarPassword: false });
  }

  private guardar(s: SesionGuardada): void {
    this.datos.set(s);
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
    this.claveEntrada = '';
    this.usuario = '';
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
