import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../environments/environment';
import { Sesion } from './sesion';

/** Añade el token a las llamadas a la API y, si el servidor responde 401, cierra la sesión. */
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
      return throwError(() => error);
    }),
  );
};
