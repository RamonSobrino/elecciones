import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';
import { Zona } from './zonas';
import { ZonasServicio } from './zonas.servicio';

const URL = `${environment.urlApi}/coordinacion/zonas`;
const tick = () => new Promise((r) => setTimeout(r));
const zona = (id: number, extra: Partial<Zona> = {}): Zona => ({ id, codigo: `J${id}`, nombre: `Z${id}`, orden: id, concejos: [], coordinadores: [], mesas: 0, ...extra });

describe('ZonasServicio', () => {
  let http: HttpTestingController;
  let s: ZonasServicio;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(ZonasServicio);
  });
  afterEach(() => TestBed.inject(Sesion).cerrar());

  it('carga las zonas ordenadas y tolera campos que falten', async () => {
    const p = s.cargar();
    const r = http.expectOne(URL);
    expect(r.request.method).toBe('GET');
    expect(r.request.headers.get('Authorization')).toBe('Bearer tok');
    r.flush([zona(2), { id: 1, codigo: 'J1', nombre: 'Z1' }]);
    await p;
    expect(s.zonas().map((z) => z.id)).toEqual([1, 2]);
    expect(s.zonas()[0].concejos).toEqual([]);
    expect(s.cargada()).toBe(true);
  });

  it('error de carga', async () => {
    const p = s.cargar();
    http.expectOne(URL).flush({}, { status: 500, statusText: 'x' });
    await p;
    expect(s.error()).toContain('500');
    expect(s.cargada()).toBe(false);
  });

  const recarga = async () => { await tick(); http.expectOne(URL).flush([]); };

  it('crea, renombra, borra, mueve y restablece con las rutas del contrato y recarga', async () => {
    let p = s.crear(' JEZ-19 ', ' Nueva ');
    let r = http.expectOne(URL);
    expect(r.request.method).toBe('POST');
    expect(r.request.body).toEqual({ codigo: 'JEZ-19', nombre: 'Nueva' });
    r.flush({}, { status: 201, statusText: 'Created' });
    await recarga(); await p;

    p = s.renombrar(zona(4, { orden: 7 }), ' Otra ');
    r = http.expectOne(`${URL}/4`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ nombre: 'Otra', orden: 7 });
    r.flush({});
    await recarga(); await p;

    p = s.borrar(4);
    r = http.expectOne(`${URL}/4`);
    expect(r.request.method).toBe('DELETE');
    r.flush(null);
    await recarga(); await p;

    p = s.moverConcejos(2, [10, 11]);
    r = http.expectOne(`${URL}/2/concejos`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ concejos: [10, 11] });
    r.flush({});
    await recarga(); await p;

    p = s.restablecer();
    r = http.expectOne(`${URL}/restablecer`);
    expect(r.request.method).toBe('POST');
    r.flush({});
    await recarga(); await p;
  });

  it('borrar una zona con concejos devuelve el 409 al que llama', async () => {
    const p = s.borrar(3);
    http.expectOne(`${URL}/3`).flush({ errores: ['La zona tiene concejos.'] }, { status: 409, statusText: 'Conflict' });
    await expect(p).rejects.toMatchObject({ status: 409 });
  });

  it('carga los concejos sin zona con su id desde /coordinacion/concejos', async () => {
    const p = s.cargarSinZona();
    const r = http.expectOne(`${environment.urlApi}/coordinacion/concejos`);
    r.flush([
      { id: 5, ine: '33001', nombre: 'Allande', circunscripcion: 'Occidental', mesas: 3, zonaId: null },
      { id: 6, ine: '33002', nombre: 'Aller', circunscripcion: 'Central', mesas: 4, zonaId: 2 },
    ]);
    await p;
    expect(s.sinZona()).toEqual([{ id: 5, ine: '33001', nombre: 'Allande' }]);
  });
});
