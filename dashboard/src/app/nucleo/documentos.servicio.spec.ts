import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Documento } from './documentos';
import { DocumentosServicio } from './documentos.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';

const RUTA = `${environment.urlApi}/coordinacion/documentos`;
const doc = (id: number): Documento => ({ id, mesa: 'M', tipo: 'OTRO', usuario: 'u', bytes: 1, contentType: 'image/jpeg', recibidaEn: '2026-12-03T20:00:00Z' });
const tick = () => new Promise((r) => setTimeout(r));

describe('DocumentosServicio', () => {
  let http: HttpTestingController;
  let s: DocumentosServicio;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(DocumentosServicio);
    let n = 0;
    vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:${++n}`);
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  });
  afterEach(() => { TestBed.inject(Sesion).cerrar(); vi.restoreAllMocks(); });

  const lista = () => http.expectOne((x) => x.url === RUTA);

  it('pide la página con filtros y tamaño y pide las miniaturas', async () => {
    s.filtrar({ zona: '3', tipo: 'CONSTITUCION', mesa: ' M1 ' });
    const r = lista();
    expect(r.request.headers.get('Authorization')).toBe('Bearer tok');
    expect(r.request.params.get('pagina')).toBe('0');
    expect(r.request.params.get('tamano')).toBe('24');
    expect(r.request.params.get('zona')).toBe('3');
    expect(r.request.params.get('tipo')).toBe('CONSTITUCION');
    expect(r.request.params.get('mesa')).toBe('M1');
    expect(r.request.params.has('concejo')).toBe(false);
    r.flush({ total: 50, elementos: [doc(1), doc(2)] });
    await tick();
    expect(s.total()).toBe(50);
    expect(s.totalPaginas()).toBe(3);
    // las miniaturas se descargan como blob con el token
    const img = http.expectOne(`${RUTA.replace('/documentos', '/actas')}/1/imagen`);
    expect(img.request.responseType).toBe('blob');
    expect(img.request.headers.get('Authorization')).toBe('Bearer tok');
    img.flush(new Blob(['x']));
  });

  it('cambiar de página pide la siguiente; cambiar un filtro vuelve a la primera', async () => {
    s.filtrar({});
    lista().flush({ total: 60, elementos: [] });
    await tick();
    s.irAPagina(2);
    const p = lista();
    expect(p.request.params.get('pagina')).toBe('2');
    p.flush({ total: 60, elementos: [] });
    await tick();
    s.irAPagina(9); // se limita a la última
    expect(s.pagina()).toBe(2);
    s.filtrar({ usuario: 'ana' });
    const f = lista();
    expect(f.request.params.get('pagina')).toBe('0');
    f.flush({ total: 1, elementos: [] });
  });

  it('error de carga', async () => {
    s.filtrar({});
    lista().flush({}, { status: 403, statusText: 'x' });
    await tick();
    expect(s.error()).not.toBeNull();
    expect(s.cargando()).toBe(false);
  });
});

