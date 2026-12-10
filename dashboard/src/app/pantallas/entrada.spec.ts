import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { interceptorAutenticacion } from '../nucleo/interceptor';
import { Sesion } from '../nucleo/sesion';
import { Entrada, validarClaveNueva } from './entrada';

const URL = environment.urlApi;

describe('Entrada: cambio de clave temporal', () => {
  let http: HttpTestingController;
  let sesion: Sesion;
  let entrada: any;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    sesion = TestBed.inject(Sesion);
    entrada = TestBed.createComponent(Entrada).componentInstance;
    entrada.usuario = 'zona1';
    entrada.clave = 'temporal-1';
  });
  afterEach(() => sesion.cerrar());

  function loginTemporal(): void {
    entrada.entrar();
    http.expectOne(`${URL}/auth/login`).flush({ token: 'tok-restringido', nombre: 'Zona', coordinacion: true, perfil: 'COORDINADOR_ZONA', debeCambiarPassword: true });
  }

  it('con clave temporal no inicia sesión y muestra el paso de cambio', () => {
    loginTemporal();
    expect(sesion.activa()).toBe(false);
    expect(entrada.paso()).toBe('cambio');
  });

  it('valida localmente', () => {
    expect(validarClaveNueva('temporal-1', 'corta', 'corta')).toContain('al menos 8');
    expect(validarClaveNueva('temporal-1', 'temporal-1', 'temporal-1')).toContain('distinta');
    expect(validarClaveNueva('temporal-1', 'nueva-clave-1', 'otra-cosa-12')).toContain('no coinciden');
    expect(validarClaveNueva('temporal-1', 'nueva-clave-1', 'nueva-clave-1')).toBe('');
    loginTemporal();
    entrada.nueva = 'corta';
    entrada.repetida = 'corta';
    entrada.cambiar();
    http.expectNone(`${URL}/auth/cambiar-password`);
    expect(entrada.error()).toContain('al menos 8');
  });

  it('cambio correcto: usa el token restringido, vuelve a entrar e inicia sesión', () => {
    loginTemporal();
    entrada.nueva = 'nueva-clave-1';
    entrada.repetida = 'nueva-clave-1';
    entrada.cambiar();
    const cambio = http.expectOne(`${URL}/auth/cambiar-password`);
    expect(cambio.request.headers.get('Authorization')).toBe('Bearer tok-restringido');
    expect(cambio.request.body).toEqual({ actual: 'temporal-1', nueva: 'nueva-clave-1' });
    cambio.flush(null, { status: 204, statusText: 'No Content' });
    const login = http.expectOne(`${URL}/auth/login`);
    expect(login.request.body).toEqual({ usuario: 'zona1', password: 'nueva-clave-1' });
    login.flush({ token: 'tok-bueno', nombre: 'Zona', coordinacion: true, perfil: 'COORDINADOR_ZONA', zonas: [{ id: 1, nombre: 'Gijón' }] });
    expect(sesion.activa()).toBe(true);
    expect(sesion.token()).toBe('tok-bueno');
  });

  it('422 muestra el mensaje del servidor', () => {
    loginTemporal();
    entrada.nueva = 'nueva-clave-1';
    entrada.repetida = 'nueva-clave-1';
    entrada.cambiar();
    http.expectOne(`${URL}/auth/cambiar-password`).flush({ errores: ['La clave actual no es correcta.'] }, { status: 422, statusText: 'Unprocessable' });
    expect(entrada.error()).toBe('La clave actual no es correcta.');
    expect(sesion.activa()).toBe(false);
  });

  it('error de red muestra aviso de conexión', () => {
    loginTemporal();
    entrada.nueva = 'nueva-clave-1';
    entrada.repetida = 'nueva-clave-1';
    entrada.cambiar();
    http.expectOne(`${URL}/auth/cambiar-password`).flush(null, { status: 500, statusText: 'Error' });
    expect(entrada.error()).toContain('No se pudo conectar');
  });

  it('Volver regresa al formulario y olvida token y clave', () => {
    loginTemporal();
    entrada.volver();
    expect(entrada.paso()).toBe('entrada');
    expect(entrada.tokenRestringido).toBe('');
    expect(entrada.temporal).toBe('');
    expect(sesion.activa()).toBe(false);
  });

  it('un 403 «Debes cambiar la contraseña» con sesión guardada la cierra', () => {
    sesion.iniciar('tok-restringido', 'Zona');
    TestBed.inject(HttpClient).get(`${URL}/resultados`).subscribe({ error: () => {} });
    http.expectOne(`${URL}/resultados`).flush({ errores: ['Debes cambiar la contraseña'] }, { status: 403, statusText: 'Forbidden' });
    expect(sesion.activa()).toBe(false);
  });

  it('otro 403 no cierra la sesión', () => {
    sesion.iniciar('tok', 'Zona');
    TestBed.inject(HttpClient).get(`${URL}/resultados`).subscribe({ error: () => {} });
    http.expectOne(`${URL}/resultados`).flush({ errores: ['Fuera de tu zona'] }, { status: 403, statusText: 'Forbidden' });
    expect(sesion.activa()).toBe(true);
  });
});
