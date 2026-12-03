import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Envio } from '../dominio/modelos';
import { Sesion } from '../nucleo/sesion';
import { CanalHttp } from './canal-http';

const MOTIVO = 'Este dato lo ha introducido coordinación y ya no se puede modificar desde la app.';
const envio: Envio = {
  uuidCliente: 'u-1',
  mesa: 'M1',
  tipo: 'ESCRUTINIO',
  votantes: 10,
  creadoEnMovil: '2026-05-31T10:00:00Z',
  secuencia: 1,
  estado: 'pendiente',
  intentos: 0,
};

describe('CanalHttp y bloqueo por coordinación', () => {
  let canal: CanalHttp;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('token', 'Ana');
    canal = TestBed.inject(CanalHttp);
    http = TestBed.inject(HttpTestingController);
  });

  it('POST /envios con 409 es un rechazo con el motivo del servidor (no se reintenta)', async () => {
    const p = canal.enviar(envio);
    http.expectOne((r) => r.url.endsWith('/envios') && r.method === 'POST').flush({ errores: [MOTIVO] }, { status: 409, statusText: 'Conflict' });
    expect(await p).toEqual({ resultado: 'rechazado', errores: [MOTIVO] });
  });

  it('GET estado RECHAZADO con motivo es un rechazo con ese motivo', async () => {
    const p = canal.consultarEstado('u-1');
    http.expectOne((r) => r.url.endsWith('/envios/u-1/estado')).flush({ estado: 'RECHAZADO', motivo: MOTIVO });
    expect(await p).toEqual({ resultado: 'rechazado', errores: [MOTIVO] });
  });
});
