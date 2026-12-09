import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { CONCURRENCIA_IMAGENES } from './actas.servicio';
import { ImagenesServicio } from './imagenes.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';

const RUTA = `${environment.urlApi}/coordinacion/actas`;
const tick = () => new Promise((r) => setTimeout(r));

describe('ImagenesServicio', () => {
  let http: HttpTestingController;
  let s: ImagenesServicio;
  let revocadas: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(ImagenesServicio);
    revocadas = [];
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { revocadas.push(u); });
  });
  afterEach(() => { TestBed.inject(Sesion).cerrar(); vi.restoreAllMocks(); });

  it('descarga con Authorization como blob, con límite de concurrencia y una vez por id', async () => {
    [1, 2, 3, 4, 5].forEach((i) => s.pedir(i));
    s.pedir(1);
    const abiertas = http.match((x) => x.url.startsWith(RUTA));
    expect(abiertas.length).toBe(CONCURRENCIA_IMAGENES);
    expect(abiertas[0].request.responseType).toBe('blob');
    expect(abiertas[0].request.headers.get('Authorization')).toBe('Bearer tok');
    abiertas[0].flush(new Blob(['x']));
    await tick();
    expect(s.urls()[1]).toBe('blob:1');
    expect(http.match((x) => x.url.startsWith(RUTA)).length).toBe(1);
  });

  it('un fallo se marca y se reintenta', async () => {
    s.pedir(7);
    http.expectOne(`${RUTA}/7/imagen`).error(new ProgressEvent('error'), { status: 500, statusText: 'x' });
    await tick();
    expect(s.fallidas().has(7)).toBe(true);
    s.reintentar(7);
    http.expectOne(`${RUTA}/7/imagen`).flush(new Blob(['x']));
    await tick();
    expect(s.fallidas().has(7)).toBe(false);
    expect(s.urls()[7]).toBeDefined();
  });

  it('liberar revoca las URL y descarta lo que llega tarde', async () => {
    s.pedir(1);
    s.pedir(2);
    http.expectOne(`${RUTA}/1/imagen`).flush(new Blob(['x']));
    await tick();
    const dos = http.expectOne(`${RUTA}/2/imagen`);
    s.liberar();
    expect(revocadas).toEqual(['blob:1']);
    expect(s.urls()).toEqual({});
    dos.flush(new Blob(['y']));
    await tick();
    expect(revocadas).toEqual(['blob:1', 'blob:2']);
    expect(s.urls()).toEqual({});
  });
});
