import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MisMesas, Perfil } from '../dominio/modelos';
import { IncidenciaServidor } from '../jornada/modelos-jornada';
import { urlServidor } from './configuracion';
import { Sesion } from './sesion';

const CLAVE_MESAS = 'interventores.misMesas';
const CLAVE_INCIDENCIAS = 'interventores.misIncidencias';

export class ErrorApi extends Error {
  constructor(
    mensaje: string,
    readonly estado: number,
  ) {
    super(mensaje);
  }
}

/** Llamadas de lectura al servidor (el envío de datos va por el CanalEnvio, no por aquí). */
@Injectable({ providedIn: 'root' })
export class ApiServidor {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  /** Últimas mesas conocidas (de la última respuesta del servidor o de la copia local). */
  readonly mesas = signal<MisMesas | null>(this.misMesasGuardadas());

  /** Incidencias del usuario según el servidor (o la última copia local). null = nunca cargadas. */
  readonly incidencias = signal<IncidenciaServidor[] | null>(this.incidenciasGuardadas());

  /** Vuelve a pedir las mesas (y las incidencias) sin molestar: si no hay sesión o red, se queda lo que había. */
  async refrescar(): Promise<void> {
    if (!this.sesion.token()) return;
    try {
      await this.misMesas();
    } catch {
      /* sin red o sin sesión: se conserva la copia local */
    }
    await this.refrescarIncidencias();
  }

  /** Solo interventores y apoderados tienen incidencias propias; fallos silenciosos como en refrescar(). */
  async refrescarIncidencias(): Promise<void> {
    if (!this.sesion.token()) return;
    const perfil = this.sesion.perfil();
    if (perfil !== 'INTERVENTOR' && perfil !== 'APODERADO') return;
    try {
      await this.misIncidencias();
    } catch {
      /* sin red o endpoint no disponible: se conserva la copia local */
    }
  }

  /** GET /mis-incidencias. Guarda la última respuesta para verla sin red. */
  async misIncidencias(): Promise<IncidenciaServidor[]> {
    try {
      const r = await firstValueFrom(
        this.http.get<IncidenciaServidor[]>(`${urlServidor()}/mis-incidencias`, { headers: { Authorization: `Bearer ${this.sesion.token()}` } }),
      );
      const lista = Array.isArray(r) ? r : [];
      try {
        localStorage.setItem(CLAVE_INCIDENCIAS, JSON.stringify(lista));
      } catch {
        /* sin almacenamiento */
      }
      this.incidencias.set(lista);
      return lista;
    } catch (e) {
      throw this.traducir(e);
    }
  }

  private incidenciasGuardadas(): IncidenciaServidor[] | null {
    try {
      const r = JSON.parse(localStorage.getItem(CLAVE_INCIDENCIAS) ?? 'null');
      return Array.isArray(r) ? r : null;
    } catch {
      return null;
    }
  }

  async entrar(usuario: string, password: string): Promise<void> {
    const r = await this.login(usuario, password);
    // Datos de otra sesión (otro perfil) no deben verse al entrar.
    this.mesas.set(null);
    this.incidencias.set(null);
    try {
      localStorage.removeItem(CLAVE_INCIDENCIAS);
      localStorage.removeItem(CLAVE_MESAS);
    } catch {
      /* nada */
    }
    this.sesion.iniciar(r.token, r.nombre, r.perfil ?? 'INTERVENTOR', r.debeCambiarPassword === true, password, usuario);
  }

  private async login(usuario: string, password: string) {
    try {
      return await firstValueFrom(
        this.http.post<{ token: string; nombre: string; perfil?: Perfil; debeCambiarPassword?: boolean }>(
          `${urlServidor()}/auth/login`,
          { usuario, password },
        ),
      );
    } catch (e) {
      throw this.traducir(e);
    }
  }

  /**
   * Cambia la clave (obligatorio tras recibir una temporal). El token anterior queda restringido,
   * así que se vuelve a entrar con la clave nueva. Si eso falla, se lanza un error con estado -2.
   */
  async cambiarPassword(actual: string, nueva: string): Promise<void> {
    try {
      await firstValueFrom(
        this.http.post<void>(
          `${urlServidor()}/auth/cambiar-password`,
          { actual, nueva },
          { headers: { Authorization: `Bearer ${this.sesion.token()}` } },
        ),
      );
    } catch (e) {
      if (e instanceof HttpErrorResponse && (e.status === 401 || e.status === 403)) {
        throw new ErrorApi('La clave actual no es correcta.', e.status);
      }
      throw this.traducir(e);
    }
    const usuario = this.sesion.usuarioEntrada();
    try {
      if (!usuario) throw new Error('sin usuario');
      const r = await this.login(usuario, nueva);
      this.sesion.iniciar(r.token, r.nombre, r.perfil ?? 'INTERVENTOR', false, nueva, usuario);
    } catch {
      throw new ErrorApi('Clave cambiada, pero no se pudo entrar de nuevo. Entra con tu clave nueva.', -2);
    }
  }

  /** Mesas del interventor. Guarda la última respuesta para poder usarla sin red. */
  async misMesas(): Promise<MisMesas> {
    const token = this.sesion.token();
    try {
      const r = await firstValueFrom(
        this.http.get<MisMesas>(`${urlServidor()}/mis-mesas`, { headers: { Authorization: `Bearer ${token}` } }),
      );
      try {
        localStorage.setItem(CLAVE_MESAS, JSON.stringify(r));
      } catch {
        /* sin almacenamiento */
      }
      this.mesas.set(r);
      return r;
    } catch (e) {
      const err = this.traducir(e);
      if (err.estado === 403 && /cambiar la contraseña/i.test(err.message)) this.sesion.exigirCambio();
      throw err;
    }
  }

  misMesasGuardadas(): MisMesas | null {
    try {
      return JSON.parse(localStorage.getItem(CLAVE_MESAS) ?? 'null');
    } catch {
      return null;
    }
  }

  private traducir(e: unknown): ErrorApi {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) return new ErrorApi('No hay conexión con el servidor.', 0);
      if (e.status === 401) return new ErrorApi('Usuario o clave incorrectos.', 401);
      const errores = e.error?.errores;
      if (Array.isArray(errores) && errores.length) return new ErrorApi(errores.join(' '), e.status);
      return new ErrorApi(`El servidor respondió con un error (${e.status}).`, e.status);
    }
    return new ErrorApi('Error inesperado.', -1);
  }
}
