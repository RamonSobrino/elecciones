import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { Capacitor } from '@capacitor/core';
import { from, switchMap, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import type { SelectorServidor } from './selector-servidor';
import { selectorServidor } from './servidor-activo';

/**
 * En la app nativa, un error de red (status 0, no un 4xx/5xx) vuelve a sondear los servidores;
 * si hay otro que responde, la petición se repite una vez contra él. Los envíos de la cola
 * no se pierden: si no hay ninguno, el error sale tal cual y la cola reintenta más tarde.
 */
export const crearInterceptor =
  (
    selector: Pick<SelectorServidor, 'candidatas' | 'alFallarRed'>,
    nativa: () => boolean,
  ): HttpInterceptorFn =>
  (req, next) => {
    if (!nativa() || selector.candidatas.length < 2) return next(req);
    const base = selector.candidatas.find((c) => req.url.startsWith(c));
    if (!base) return next(req);
    return next(req).pipe(
      catchError((e) => {
        if (!(e instanceof HttpErrorResponse) || e.status !== 0) return throwError(() => e);
        return from(selector.alFallarRed(base)).pipe(
          switchMap((nueva) =>
            nueva === base
              ? throwError(() => e)
              : next(req.clone({ url: nueva + req.url.slice(base.length) })),
          ),
        );
      }),
    );
  };

export const interceptorServidor = crearInterceptor(selectorServidor, () =>
  Capacitor.isNativePlatform(),
);
