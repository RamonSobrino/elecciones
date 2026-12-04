import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Acta } from './actas';
import { ActasServicio, CONCURRENCIA_IMAGENES } from './actas.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';

const URL_ACTAS = `${environment.urlApi}/coordinacion/actas`;
const acta = (id: number): Acta => ({ id, mesa: 'M1', tipo: 'ESCRUTINIO', usuario: 'u', nombre: 'Ana', perfil: 'INTERVENTOR', bytes: 1, contentType: 'image/jpeg', recibidaEn: '2026-12-03T20:00:00Z' });
const sol = { codigo: 'M1', concejo: 'Oviedo', colegio: 'Colegio' };
const tick = () => new Promise((r) => setTimeout(r));

describe('ActasServicio', () => {
  let http: HttpTestingController;
  let s: ActasServicio;
  let revocadas: string[];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(ActasServicio);
    revocadas = [];
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation((u) => { revocadas.push(u); });
  });
  afterEach(() => { TestBed.inject(Sesion).cerrar(); vi.restoreAllMocks(); });

  it('lista las actas de la mesa con el token', async () => {
    s.abrir(sol);
    const r = http.expectOne((x) => x.url === URL_ACTAS);
    expect(r.request.params.get('mesa')).toBe('M1');
    expect(r.request.headers.get('Authorization')).toBe('Bearer tok');
    r.flush([]);
    await tick();
    expect(s.actas()).toEqual([]);
    expect(s.cargando()).toBe(false);
  });

  it('descarga las imágenes como blob con límite de concurrencia', async () => {
    s.abrir(sol);
    http.expectOne((x) => x.url === URL_ACTAS).flush([1, 2, 3, 4, 5].map(acta));
    await tick();
    const abiertas = http.match((x) => x.url.endsWith('/imagen'));
    expect(abiertas.length).toBe(CONCURRENCIA_IMAGENES);
    expect(abiertas[0].request.responseType).toBe('blob');
    expect(abiertas[0].request.headers.get('Authorization')).toBe('Bearer tok');
    abiertas[0].flush(new Blob(['x']));
    await tick();
    expect(s.urls()[1]).toBe('blob:1');
    // al acabar una se lanza la siguiente
    expect(http.match((x) => x.url.endsWith('/imagen')).length).toBe(1);
  });

  it('un fallo de imagen se marca y se puede reintentar', async () => {
    s.abrir(sol);
    http.expectOne((x) => x.url === URL_ACTAS).flush([acta(7)]);
    await tick();
    http.expectOne(`${URL_ACTAS}/7/imagen`).error(new ProgressEvent('error'), { status: 500, statusText: 'err' });
    await tick();
    expect(s.fallidas().has(7)).toBe(true);
    s.reintentar(7);
    http.expectOne(`${URL_ACTAS}/7/imagen`).flush(new Blob(['x']));
    await tick();
    expect(s.fallidas().has(7)).toBe(false);
    expect(s.urls()[7]).toBeDefined();
  });

  it('al cerrar revoca todas las URL y descarta lo que llega tarde', async () => {
    s.abrir(sol);
    http.expectOne((x) => x.url === URL_ACTAS).flush([acta(1), acta(2)]);
    await tick();
    http.expectOne(`${URL_ACTAS}/1/imagen`).flush(new Blob(['x']));
    await tick();
    const dos = http.expectOne(`${URL_ACTAS}/2/imagen`);
    s.cerrar();
    expect(revocadas).toEqual(['blob:1']);
    expect(s.urls()).toEqual({});
    expect(s.solicitud()).toBeNull();
    // la 2 llega después de cerrar: se crea y se revoca al instante
    dos.flush(new Blob(['y']));
    await tick();
    expect(revocadas).toEqual(['blob:1', 'blob:2']);
    expect(s.urls()).toEqual({});
  });

  it('error de lista', async () => {
    s.abrir(sol);
    http.expectOne((x) => x.url === URL_ACTAS).flush({}, { status: 500, statusText: 'x' });
    await tick();
    expect(s.error()).toContain('500');
  });
});
