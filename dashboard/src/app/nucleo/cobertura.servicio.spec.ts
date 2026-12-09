import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { CoberturaServicio } from './cobertura.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';

const RUTA = `${environment.urlApi}/coordinacion/cobertura`;

describe('CoberturaServicio', () => {
  let http: HttpTestingController;
  let s: CoberturaServicio;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(CoberturaServicio);
  });
  afterEach(() => TestBed.inject(Sesion).cerrar());

  it('pide rojas y ámbar y las junta con las rojas primero', async () => {
    const p = s.cargar();
    const [rojas, ambar] = http.match((x) => x.url === RUTA);
    expect(rojas.request.params.get('estado')).toBe('ROJO');
    expect(ambar.request.params.get('estado')).toBe('AMBAR');
    expect(rojas.request.headers.get('Authorization')).toBe('Bearer tok');
    ambar.flush([{ codigo: 'a', concejo: 'Aller', estado: 'AMBAR', apoderados: [{ nombre: 'Pedro', telefono: '600' }] }]);
    rojas.flush([{ codigo: 'b', concejo: 'Lena', estado: 'ROJO', interventores: [] }]);
    await p;
    expect(s.mesas().map((m) => m.estado)).toEqual(['ROJO', 'AMBAR']);
    expect(s.cargando()).toBe(false);
  });

  it('error de carga', async () => {
    const p = s.cargar();
    http.match((x) => x.url === RUTA).forEach((r) => r.flush({}, { status: 500, statusText: 'x' }));
    await p;
    expect(s.error()).toContain('500');
  });
});
