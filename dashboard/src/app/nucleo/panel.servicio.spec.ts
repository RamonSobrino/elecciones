import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Panel } from '../modelo';
import { interceptorAutenticacion } from './interceptor';
import { FETCH, PanelServicio } from './panel.servicio';
import { Sesion } from './sesion';

const URL_PANEL = `${environment.urlApi}/coordinacion/panel`;

function panelDe(version: number): Panel {
  return { version, generadoEn: '2026-05-24T21:00:00Z', candidaturas: [], asturias: {} as Panel['asturias'], circunscripciones: [] };
}

function flujo(...trozos: string[]): typeof fetch {
  return (async () => {
    const enc = new TextEncoder();
    const cuerpo = new ReadableStream<Uint8Array>({
      start(c) {
        for (const t of trozos) c.enqueue(enc.encode(t));
        // el flujo queda abierto, como un SSE real
      },
    });
    return { ok: true, status: 200, body: cuerpo } as Response;
  }) as typeof fetch;
}

describe('PanelServicio', () => {
  let http: HttpTestingController;

  function preparar(fetchSimulado?: typeof fetch): PanelServicio {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorAutenticacion])),
        provideHttpClientTesting(),
        ...(fetchSimulado ? [{ provide: FETCH, useValue: fetchSimulado }] : []),
      ],
    });
    TestBed.inject(Sesion).iniciar('token-prueba', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(PanelServicio);
  }

  afterEach(() => {
    TestBed.inject(PanelServicio).detener();
    TestBed.inject(Sesion).cerrar();
  });

  it('al iniciar pide el panel con el token', () => {
    const s = preparar(flujo());
    s.iniciar();
    const r = http.expectOne(URL_PANEL);
    expect(r.request.headers.get('Authorization')).toBe('Bearer token-prueba');
    r.flush(panelDe(5));
    expect(s.panel()?.version).toBe(5);
    expect(s.ultimaActualizacion()).not.toBeNull();
  });

  it('una versión mayor vuelve a pedir el panel; una igual o menor no', () => {
    const s = preparar(flujo());
    s.iniciar();
    http.expectOne(URL_PANEL).flush(panelDe(5));
    s.alRecibirVersion(5);
    s.alRecibirVersion(4);
    http.expectNone(URL_PANEL);
    s.alRecibirVersion(6);
    http.expectOne(URL_PANEL).flush(panelDe(6));
    expect(s.panel()?.version).toBe(6);
  });

  it('con una petición en curso solo encola una más', () => {
    const s = preparar(flujo());
    s.iniciar();
    http.expectOne(URL_PANEL).flush(panelDe(1));
    s.alRecibirVersion(2);
    const primera = http.expectOne(URL_PANEL);
    s.alRecibirVersion(3);
    s.alRecibirVersion(4);
    http.expectNone(URL_PANEL);
    primera.flush(panelDe(2));
    const segunda = http.expectOne(URL_PANEL);
    segunda.flush(panelDe(4));
    http.expectNone(URL_PANEL);
    expect(s.panel()?.version).toBe(4);
  });

  it('reacciona a un evento version recibido por el flujo SSE', async () => {
    const s = preparar(flujo(': ping\n\nevent: version\ndata: {"ver', 'sion": 8}\n\n'));
    s.iniciar();
    http.expectOne(URL_PANEL).flush(panelDe(1));
    await vi.waitFor(() => {
      expect(s.conexion()).toBe('en directo');
      const peticiones = http.match(URL_PANEL);
      expect(peticiones.length).toBe(1);
      peticiones[0].flush(panelDe(8));
    });
    expect(s.panel()?.version).toBe(8);
  });

  it('un 401 al pedir el panel cierra la sesión', () => {
    const s = preparar(flujo());
    s.iniciar();
    http.expectOne(URL_PANEL).flush('no', { status: 401, statusText: 'Unauthorized' });
    expect(TestBed.inject(Sesion).activa()).toBe(false);
  });

  it('si el flujo falla pasa a reconectando', async () => {
    const s = preparar((async () => {
      throw new Error('sin red');
    }) as typeof fetch);
    s.iniciar();
    http.expectOne(URL_PANEL).flush(panelDe(1));
    await vi.waitFor(() => expect(s.conexion()).toBe('reconectando'));
  });
});
