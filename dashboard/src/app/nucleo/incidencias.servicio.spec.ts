import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Incidencia } from './incidencias';
import { IncidenciasServicio } from './incidencias.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';

const URL = `${environment.urlApi}/coordinacion`;
const inc = (id: number, extra: Partial<Incidencia> = {}): Incidencia => ({ id, mesa: 'M1', categoria: 'OTRA', gravedad: 'ALTA', descripcion: 'd', estado: 'ABIERTA', ...extra });
const tick = () => new Promise((r) => setTimeout(r));

describe('IncidenciasServicio', () => {
  let http: HttpTestingController;
  let s: IncidenciasServicio;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(IncidenciasServicio);
  });
  afterEach(() => TestBed.inject(Sesion).cerrar());

  const pedidas = () => http.match((x) => x.url === `${URL}/incidencias`);

  it('carga la lista con los filtros y, aparte, el aviso de altas abiertas', async () => {
    s.filtros.set({ estado: 'EN_GESTION', gravedad: '', zona: '2', concejo: '', mesa: '' });
    const p = s.cargar();
    const [lista, altas] = pedidas();
    expect(lista.request.headers.get('Authorization')).toBe('Bearer tok');
    expect(lista.request.params.get('estado')).toBe('EN_GESTION');
    expect(lista.request.params.get('zona')).toBe('2');
    expect(lista.request.params.has('gravedad')).toBe(false);
    expect(altas.request.params.get('estado')).toBe('ABIERTA');
    expect(altas.request.params.get('gravedad')).toBe('ALTA');
    lista.flush([inc(1, { estado: 'EN_GESTION' })]);
    altas.flush([inc(5), inc(6)]);
    await p;
    expect(s.lista()).toHaveLength(1);
    expect(s.altasAbiertas()).toBe(2);
    expect(s.hayAltas()).toBe(true);
    expect(s.cargando()).toBe(false);
  });

  it('cambiar el estado envía PUT {estado, nota} y recarga', async () => {
    const p = s.cambiarEstado(9, 'RESUELTA', ' ya está ');
    const r = http.expectOne(`${URL}/incidencias/9`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ estado: 'RESUELTA', nota: 'ya está' });
    r.flush({});
    await tick();
    pedidas().forEach((x) => x.flush([]));
    expect(await p).toBeNull();
  });

  it('una nota vacía va como null; un estado inválido no llama al servidor', async () => {
    const p = s.cambiarEstado(9, 'EN_GESTION', '  ');
    const r = http.expectOne(`${URL}/incidencias/9`);
    expect(r.request.body).toEqual({ estado: 'EN_GESTION', nota: null });
    r.flush({});
    await tick();
    pedidas().forEach((x) => x.flush([]));
    await p;
    expect(await s.cambiarEstado(9, 'XX', '')).toContain('estado');
    http.expectNone(`${URL}/incidencias/9`);
  });

  it('devuelve el error del servidor al cambiar el estado', async () => {
    const p = s.cambiarEstado(9, 'RESUELTA', '');
    http.expectOne(`${URL}/incidencias/9`).flush({ errores: ['Fuera de tu zona'] }, { status: 403, statusText: 'Forbidden' });
    expect(await p).toBe('Fuera de tu zona');
  });

  it('error de carga', async () => {
    const p = s.cargar();
    pedidas().forEach((x) => x.flush({}, { status: 500, statusText: 'x' }));
    await p;
    expect(s.error()).toContain('500');
  });

  it('las fotos son los documentos INCIDENCIA de la mesa que apuntan a ella', async () => {
    const p = s.fotos(inc(1, { uuidCliente: 'u-1', mesa: '33-1-1-1-U' }));
    const r = http.expectOne((x) => x.url === `${URL}/documentos`);
    expect(r.request.params.get('tipo')).toBe('INCIDENCIA');
    expect(r.request.params.get('mesa')).toBe('33-1-1-1-U');
    r.flush({ total: 2, elementos: [{ id: 1, incidencia: 'u-1' }, { id: 2, incidencia: 'otra' }] });
    expect((await p).map((d) => d.id)).toEqual([1]);
  });
});
