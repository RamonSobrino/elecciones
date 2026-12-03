import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, firstValueFrom, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

const A = 'https://a.example/api';
const B = 'http://192.168.1.5:8099/api';
const alFallarRed = vi.fn(async () => B);

import { crearInterceptor } from './interceptor-servidor';

const interceptorServidor = crearInterceptor({ candidatas: [A, B], alFallarRed }, () => true);

const peticion = () => new HttpRequest('GET', `${A}/mis-mesas`);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sig = (r: HttpRequest<unknown>) => Observable<any>;
const ejecutar = (siguiente: Sig) =>
  firstValueFrom(
    (interceptorServidor as unknown as (r: HttpRequest<unknown>, n: Sig) => Observable<unknown>)(
      peticion(),
      siguiente,
    ),
  );

describe('interceptorServidor', () => {
  it('error de red: sondea y repite contra el otro servidor', async () => {
    const urls: string[] = [];
    const r = await ejecutar((req) => {
      urls.push(req.url);
      return req.url.startsWith(A)
        ? throwError(() => new HttpErrorResponse({ status: 0 }))
        : of(new HttpResponse({ status: 200 }));
    });
    expect(urls).toEqual([`${A}/mis-mesas`, `${B}/mis-mesas`]);
    expect((r as HttpResponse<unknown>).status).toBe(200);
  });

  it('un 4xx/5xx no cambia de servidor', async () => {
    alFallarRed.mockClear();
    await expect(
      ejecutar(() => throwError(() => new HttpErrorResponse({ status: 500 }))),
    ).rejects.toMatchObject({ status: 500 });
    await expect(
      ejecutar(() => throwError(() => new HttpErrorResponse({ status: 401 }))),
    ).rejects.toMatchObject({ status: 401 });
    expect(alFallarRed).not.toHaveBeenCalled();
  });
});
