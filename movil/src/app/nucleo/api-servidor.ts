import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MisMesas } from '../dominio/modelos';
import { urlServidor } from './configuracion';
import { Sesion } from './sesion';

const CLAVE_MESAS = 'interventores.misMesas';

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

  async entrar(usuario: string, password: string): Promise<void> {
    try {
      const r = await firstValueFrom(
        this.http.post<{ token: string; nombre: string }>(`${urlServidor()}/auth/login`, { usuario, password }),
      );
      this.sesion.iniciar(r.token, r.nombre);
    } catch (e) {
      throw this.traducir(e);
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
      return r;
    } catch (e) {
      throw this.traducir(e);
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
