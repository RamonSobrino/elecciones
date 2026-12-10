import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Sesion } from './sesion';

export const MENSAJE_DEBE_CAMBIAR_PASSWORD = 'Debes cambiar la contraseña';

/** Añade el token a las llamadas a la API y, si el servidor responde 401 (o 403 por clave temporal sin cambiar), cierra la sesión. */
export const interceptorAutenticacion: HttpInterceptorFn = (peticion, siguiente) => {
  const sesion = inject(Sesion);
  const token = sesion.token();
  const esApi = peticion.url.startsWith(environment.urlApi);
  const con = token && esApi ? peticion.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : peticion;
  return siguiente(con).pipe(
    catchError((error: unknown) => {
      // Un 401 en el login es "clave incorrecta", no una sesión caducada.
      if (error instanceof HttpErrorResponse && error.status === 401 && !peticion.url.endsWith('/auth/login')) {
        sesion.cerrar();
      }
      // Sesión guardada con token restringido (clave temporal): se cierra para que Entrada pida el cambio.
      if (
        sesion.activa() &&
        error instanceof HttpErrorResponse &&
        error.status === 403 &&
        (error.error as { errores?: string[] } | null)?.errores?.includes(MENSAJE_DEBE_CAMBIAR_PASSWORD)
      ) {
        sesion.cerrar();
      }
      return throwError(() => error);
    }),
  );
};
