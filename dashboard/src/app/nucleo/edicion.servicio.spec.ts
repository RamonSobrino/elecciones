import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Panel } from '../modelo';
import { EnvioEntrada } from './edicion';
import { EdicionServicio, SONDEO_MAXIMO_MS, SONDEO_MS } from './edicion.servicio';
import { interceptorAutenticacion } from './interceptor';
import { PanelServicio } from './panel.servicio';
import { Sesion } from './sesion';

const URL = environment.urlApi;
const envio: EnvioEntrada = { uuidCliente: 'uuid-1', mesa: 'M1', tipo: 'PARTICIPACION_12', votantes: 10, creadoEnMovil: '2026-05-24T19:00:00.000Z' };

describe('EdicionServicio', () => {
  let http: HttpTestingController;
  let servicio: EdicionServicio;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('token-coord', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    servicio = TestBed.inject(EdicionServicio);
  });
  afterEach(() => {
    vi.useRealTimers();
    TestBed.inject(Sesion).cerrar();
  });

  it('envía con el token, sondea el estado y confirma al guardarse', async () => {
    const pedir = vi.spyOn(TestBed.inject(PanelServicio), 'pedirPanel');
    const p = servicio.enviar(envio);
    const post = http.expectOne(`${URL}/envios`);
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('Authorization')).toBe('Bearer token-coord');
    expect(post.request.body).toEqual(envio);
    post.flush({ uuidCliente: 'uuid-1', estado: 'ACEPTADO' }, { status: 202, statusText: 'Accepted' });
    await vi.advanceTimersByTimeAsync(0);
    http.expectOne(`${URL}/envios/uuid-1/estado`).flush({ uuidCliente: 'uuid-1', estado: 'ACEPTADO' });
    await vi.advanceTimersByTimeAsync(SONDEO_MS);
    http.expectOne(`${URL}/envios/uuid-1/estado`).flush({ uuidCliente: 'uuid-1', estado: 'GUARDADO', version: 3 });
    await expect(p).resolves.toEqual({ estado: 'GUARDADO', version: 3 });
    expect(servicio.guardados()).toBe(1);
    expect(pedir).toHaveBeenCalled();
  });

  it('muestra el motivo si el envío queda RECHAZADO', async () => {
    const p = servicio.enviar(envio);
    http.expectOne(`${URL}/envios`).flush({}, { status: 202, statusText: 'Accepted' });
    await vi.advanceTimersByTimeAsync(0);
    http.expectOne(`${URL}/envios/uuid-1/estado`).flush({ estado: 'RECHAZADO', motivo: 'Las sumas no cuadran.' });
    await expect(p).resolves.toEqual({ estado: 'RECHAZADO', motivo: 'Las sumas no cuadran.' });
    expect(servicio.guardados()).toBe(0);
  });

  it('un 4xx del POST se muestra tal cual, sin sondear', async () => {
    const p = servicio.enviar(envio);
    http.expectOne(`${URL}/envios`).flush({ errores: ['Este dato lo ha introducido coordinación.', 'Otro.'] }, { status: 409, statusText: 'Conflict' });
    await expect(p).resolves.toEqual({ estado: 'ERROR', motivo: 'Este dato lo ha introducido coordinación. Otro.' });
    http.expectNone(`${URL}/envios/uuid-1/estado`);
  });

  it('tras ~15 s sin confirmación queda PENDIENTE', async () => {
    const p = servicio.enviar(envio);
    http.expectOne(`${URL}/envios`).flush({}, { status: 202, statusText: 'Accepted' });
    await vi.advanceTimersByTimeAsync(0);
    for (let t = 0; t <= SONDEO_MAXIMO_MS + SONDEO_MS; t += SONDEO_MS) {
      http.match(`${URL}/envios/uuid-1/estado`).forEach((x) => x.flush({ estado: 'ACEPTADO' }));
      await vi.advanceTimersByTimeAsync(SONDEO_MS);
    }
    await expect(p).resolves.toEqual({ estado: 'PENDIENTE' });
  });

  it('abre la mesa del panel por código, con las candidaturas de su concejo', () => {
    const panel = {
      version: 1,
      candidaturas: [{ siglas: 'PSOE', nombre: 'PSOE', orden: 1 }],
      circunscripciones: [
        {
          concejos: [
            {
              nombre: 'Oviedo',
              candidaturasMunicipales: [{ siglas: 'AV', nombre: 'Agrupación', orden: 1 }],
              mesas: [{ codigo: 'M1', colegio: 'C', censo: 100, p12: 5, p14: null, p16: null, p18: null, escrutinio: null }],
            },
          ],
        },
      ],
    } as unknown as Panel;
    TestBed.inject(PanelServicio).panel.set(panel);
    expect(servicio.abrir('NO-EXISTE')).toBe(false);
    expect(servicio.abrir('M1')).toBe(true);
    const s = servicio.solicitud()!;
    expect(s.concejo).toBe('Oviedo');
    expect(s.tipo).toBe('PARTICIPACION_14'); // el primero que falta
    expect(s.candidaturasMunicipales.map((c) => c.siglas)).toEqual(['AV']);
    servicio.abrir('M1', 'ESCRUTINIO');
    expect(servicio.solicitud()!.tipo).toBe('ESCRUTINIO');
    servicio.cerrar();
    expect(servicio.solicitud()).toBeNull();
  });
});
