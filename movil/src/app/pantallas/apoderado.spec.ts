import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { filtrarMesas } from '../dominio/estado-mesa';
import { Mesa, MisMesas } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from '../envios/almacen-envios';
import { AlmacenMemoria } from '../envios/almacen-memoria';
import { CANAL_ENVIO } from '../envios/canal-envio';
import { ColaEnvios } from '../envios/cola-envios';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { requiereCambio, requiereSesion, soloApoderado, soloInterventor } from '../app.routes';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';
import { CambiarPassword, validarClaveNueva } from './cambiar-password';
import { Concejos } from './concejos';
import { MesasConcejo } from './mesas-concejo';
import { MiMesa } from './mi-mesa';

const mesa = (codigo: string, concejo: string, colegio: string, localidad: string, extra: Partial<Mesa> = {}): Mesa => ({
  codigo, concejo, circunscripcion: 'X', colegio, localidad, censo: 100, ...extra,
});

const datos: MisMesas = {
  perfil: 'APODERADO',
  candidaturas: [],
  concejos: [
    { ine: '33044', nombre: 'Oviedo' },
    { ine: '33024', nombre: 'Gijón' },
  ],
  mesas: [
    mesa('33044-001-A', 'Oviedo', 'Colegio Público Pérez Ayala', 'Oviedo'),
    mesa('33044-002-A', 'Oviedo', 'Instituto Alfonso II', 'Lugones', { bloqueados: ['ESCRUTINIO'] }),
    mesa('33024-001-A', 'Gijón', 'Escuela Infantil', 'Gijón'),
  ],
};

function preparar(
  params: Record<string, string> = {},
  cola: unknown = { envios: () => [], pendientes: () => [] },
  operaciones?: unknown,
) {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ALMACEN_ENVIOS, useValue: new AlmacenMemoria() },
      { provide: CANAL_ENVIO, useValue: {} },
      { provide: ColaEnvios, useValue: cola },
      ...(operaciones ? [{ provide: ColaOperaciones, useValue: operaciones }] : []),
      { provide: ActivatedRoute, useValue: { snapshot: { data: {}, paramMap: { get: (k: string) => params[k] ?? null } } } },
    ],
  });
  const api = TestBed.inject(ApiServidor);
  api.mesas.set(datos);
  vi.spyOn(api, 'misMesas').mockResolvedValue(datos);
  return api;
}

const ctx = [{} as never, {} as never] as const;

describe('Cambio de contraseña obligatorio', () => {
  it('validación: vacía, corta, igual a la actual y no coincidente', () => {
    expect(validarClaveNueva('', 'abcdefgh', 'abcdefgh')).toContain('actual');
    expect(validarClaveNueva('temp', 'corta', 'corta')).toContain('8');
    expect(validarClaveNueva('abcdefgh', 'abcdefgh', 'abcdefgh')).toContain('distinta');
    expect(validarClaveNueva('temp', 'abcdefgh', 'abcdefgx')).toContain('no coinciden');
    expect(validarClaveNueva('temp', 'abcdefgh', 'abcdefgh')).toBe('');
  });

  it('el guard manda a cambiar-password mientras debeCambiarPassword y deja pasar después', () => {
    preparar();
    const sesion = TestBed.inject(Sesion);
    const router = TestBed.inject(Router);
    sesion.iniciar('tok', 'Ana', 'INTERVENTOR', true, 'temporal1');
    const aUrl = (r: unknown) => (typeof r === 'boolean' ? r : router.serializeUrl(r as never));
    expect(aUrl(TestBed.runInInjectionContext(() => requiereSesion(...ctx)))).toBe('/cambiar-password');
    expect(TestBed.runInInjectionContext(() => requiereCambio(...ctx))).toBe(true);

    sesion.passwordCambiada();
    expect(TestBed.runInInjectionContext(() => requiereSesion(...ctx))).toBe(true);
    expect(aUrl(TestBed.runInInjectionContext(() => requiereCambio(...ctx)))).toBe('/mesa');
  });

  it('con la clave en memoria no se pide la actual; al cambiar se llama al servidor y se libera la sesión', async () => {
    preparar();
    const sesion = TestBed.inject(Sesion);
    const http = TestBed.inject(HttpTestingController);
    sesion.iniciar('tok', 'Ana', 'INTERVENTOR', true, 'temporal1', 'ana');
    const f = TestBed.createComponent(CambiarPassword);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('#actual')).toBeNull();
    expect(el.querySelectorAll('input[type=password]').length).toBe(2);

    const c = f.componentInstance as any;
    c.nueva.set('corta');
    c.repetida.set('corta');
    await c.guardar(new Event('submit'));
    f.detectChanges();
    expect(el.textContent).toContain('al menos 8');
    http.expectNone((r) => r.url.endsWith('/auth/cambiar-password'));

    c.nueva.set('nuevaClave1');
    c.repetida.set('nuevaClave1');
    const p = c.guardar(new Event('submit'));
    const req = http.expectOne((r) => r.url.endsWith('/auth/cambiar-password'));
    expect(req.request.body).toEqual({ actual: 'temporal1', nueva: 'nuevaClave1' });
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush(null, { status: 204, statusText: 'No Content' });
    const login = await vi.waitFor(() => http.expectOne((r) => r.url.endsWith('/auth/login')));
    expect(login.request.body).toEqual({ usuario: 'ana', password: 'nuevaClave1' });
    login.flush({ token: 'tok2', nombre: 'Ana', perfil: 'INTERVENTOR', debeCambiarPassword: false });
    await p;
    expect(sesion.debeCambiarPassword()).toBe(false);
    expect(sesion.token()).toBe('tok2');
  });

  it('pide la clave actual si la app se reinició y muestra el error del servidor', async () => {
    preparar();
    const sesion = TestBed.inject(Sesion);
    const http = TestBed.inject(HttpTestingController);
    sesion.iniciar('tok', 'Ana', 'INTERVENTOR', true); // sin clave en memoria
    const f = TestBed.createComponent(CambiarPassword);
    f.detectChanges();
    expect(f.nativeElement.querySelector('#actual')).not.toBeNull();
    const c = f.componentInstance as any;
    c.actual.set('mala');
    c.nueva.set('nuevaClave1');
    c.repetida.set('nuevaClave1');
    const p = c.guardar(new Event('submit'));
    http.expectOne((r) => r.url.endsWith('/auth/cambiar-password')).flush({}, { status: 403, statusText: 'Forbidden' });
    await p;
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('La clave actual no es correcta.');
    expect(sesion.debeCambiarPassword()).toBe(true);
  });
});

describe('Errores del cambio de contraseña', () => {
  async function intentar(status: number, body: any) {
    preparar();
    const sesion = TestBed.inject(Sesion);
    const http = TestBed.inject(HttpTestingController);
    sesion.iniciar('tok', 'Ana', 'INTERVENTOR', true, 'temporal1', 'ana');
    const f = TestBed.createComponent(CambiarPassword);
    f.detectChanges();
    const c = f.componentInstance as any;
    c.nueva.set('nuevaClave1');
    c.repetida.set('nuevaClave1');
    const p = c.guardar(new Event('submit'));
    http.expectOne((r) => r.url.endsWith('/auth/cambiar-password')).flush(body, { status, statusText: 'x' });
    return { f, p, sesion, http };
  }

  it('422 muestra el texto del servidor', async () => {
    const { f, p, sesion } = await intentar(422, { errores: ['La clave actual no es correcta.', 'Otra'] });
    await p;
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('La clave actual no es correcta. Otra');
    expect(sesion.debeCambiarPassword()).toBe(true);
  });

  it('si falla volver a entrar tras el 204 se va al login con aviso', async () => {
    const { p, sesion, http } = await intentar(204, null);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const login = await vi.waitFor(() => http.expectOne((r) => r.url.endsWith('/auth/login')));
    login.flush({}, { status: 500, statusText: 'err' });
    await p;
    expect(sesion.activa()).toBe(false);
    expect(sesion.avisoEntrada()).toContain('Entra con tu clave nueva');
  });

  it('un 403 «Debes cambiar la contraseña» en otra llamada lleva a cambiar-password', async () => {
    const api = preparar();
    (api.misMesas as any).mockRestore?.();
    const sesion = TestBed.inject(Sesion);
    const http = TestBed.inject(HttpTestingController);
    sesion.iniciar('tok', 'Ana', 'INTERVENTOR', false);
    const p = api.misMesas().catch(() => undefined);
    http.expectOne((r) => r.url.endsWith('/mis-mesas')).flush({ errores: ['Debes cambiar la contraseña'] }, { status: 403, statusText: 'Forbidden' });
    await p;
    expect(sesion.debeCambiarPassword()).toBe(true);
  });
});

describe('Perfiles y rutas', () => {
  it('login: sin perfil se asume interventor y sin debeCambiarPassword = false', async () => {
    const api = preparar();
    const sesion = TestBed.inject(Sesion);
    const http = TestBed.inject(HttpTestingController);
    const p = api.entrar('u', 'clave');
    http.expectOne((r) => r.url.endsWith('/auth/login')).flush({ token: 't', nombre: 'Ana' });
    await p;
    expect(sesion.perfil()).toBe('INTERVENTOR');
    expect(sesion.debeCambiarPassword()).toBe(false);
  });

  it('interventor: «mesa» pasa y «concejos» redirige; apoderado al revés', () => {
    preparar();
    const sesion = TestBed.inject(Sesion);
    const router = TestBed.inject(Router);
    const url = (r: unknown) => (typeof r === 'boolean' ? r : router.serializeUrl(r as never));
    sesion.iniciar('t', 'Ana', 'INTERVENTOR');
    expect(TestBed.runInInjectionContext(() => soloInterventor(...ctx))).toBe(true);
    expect(url(TestBed.runInInjectionContext(() => soloApoderado(...ctx)))).toBe('/mesa');
    sesion.iniciar('t', 'Ana', 'APODERADO');
    expect(url(TestBed.runInInjectionContext(() => soloInterventor(...ctx)))).toBe('/concejos');
    expect(TestBed.runInInjectionContext(() => soloApoderado(...ctx))).toBe(true);
  });
});

describe('Inicio del apoderado', () => {
  it('lista sus concejos con el número de mesas', () => {
    preparar();
    TestBed.inject(Sesion).iniciar('t', 'Luis', 'APODERADO');
    const f = TestBed.createComponent(Concejos);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    const tarjetas = Array.from(el.querySelectorAll('a.tarjeta'));
    expect(tarjetas.map((t) => t.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Oviedo2 mesas', 'Gijón1 mesa']);
    expect(tarjetas[0].getAttribute('href')).toBe('/concejos/33044');
    expect(el.textContent).toContain('Apoderado');
  });

  it('no deja salir con una operación pendiente (constitución o incidencia)', () => {
    preparar({}, undefined, { pendientes: () => [{ id: 'op-1' }] });
    const sesion = TestBed.inject(Sesion);
    sesion.iniciar('t', 'Luis', 'APODERADO');
    const f = TestBed.createComponent(Concejos);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    const boton = Array.from(el.querySelectorAll('button')).find((b) => b.textContent!.includes('Salir'))!;
    boton.click();
    f.detectChanges();
    expect(sesion.activa()).toBe(true);
    expect(el.querySelector('[role="alert"]')!.textContent).toContain('Tienes 1 envío(s) pendientes');
  });

  it('el buscador filtra por código, local y localidad, sin acentos, y cada mesa enlaza a su pantalla', () => {
    preparar({ ine: '33044' });
    const f = TestBed.createComponent(MesasConcejo);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    const filas = () => Array.from(el.querySelectorAll('a.fila-mesa'));
    expect(filas().length).toBe(2);
    expect(filas()[0].getAttribute('href')).toBe('/mesa/33044-001-A');

    const c = f.componentInstance as any;
    c.consulta.set('lugones');
    f.detectChanges();
    expect(filas().length).toBe(1);
    expect(filas()[0].textContent).toContain('33044-002-A');
    expect(filas()[0].querySelector('.chip-bloqueado')).not.toBeNull();

    c.consulta.set('perez ayala');
    f.detectChanges();
    expect(filas()[0].textContent).toContain('33044-001-A');

    c.consulta.set('002');
    f.detectChanges();
    expect(filas().length).toBe(1);

    c.consulta.set('zzz');
    f.detectChanges();
    expect(filas().length).toBe(0);
    expect(el.textContent).toContain('Ninguna mesa coincide');
  });

  it('muestra lo ya enviado desde la cola local', () => {
    const envios = [
      { mesa: '33044-001-A', tipo: 'PARTICIPACION_12', estado: 'enviado' },
      { mesa: '33044-001-A', tipo: 'PARTICIPACION_14', estado: 'pendiente' },
      { mesa: '33044-001-A', tipo: 'ESCRUTINIO', estado: 'rechazado' },
    ];
    preparar({ ine: '33044' }, { envios: () => envios, pendientes: () => [] });
    const f = TestBed.createComponent(MesasConcejo);
    f.detectChanges();
    const fila = f.nativeElement.querySelector('a.fila-mesa') as HTMLElement;
    expect(fila.querySelectorAll('.chip-enviado').length).toBe(1);
    expect(fila.querySelectorAll('.chip-pendiente').length).toBe(1);
    expect(fila.querySelectorAll('.chip-rechazado').length).toBe(1);
  });

  it('filtrarMesas sin consulta devuelve todas', () => {
    expect(filtrarMesas(datos.mesas, '  ').length).toBe(3);
  });
});

describe('Mi mesa', () => {
  it('interventor: solo una mesa (aunque el dato trajera más), sin enlace de vuelta a concejos', () => {
    preparar();
    TestBed.inject(Sesion).iniciar('t', 'Ana', 'INTERVENTOR');
    const f = TestBed.createComponent(MiMesa);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('h1')!.textContent).toBe('Mi mesa');
    expect([...el.querySelectorAll('h2')].filter((h) => h.textContent?.startsWith('Mesa ')).length).toBe(1);
    expect(el.querySelector('a.volver')).toBeNull();
    expect(el.textContent).toContain('Interventor');
  });

  it('apoderado con una mesa elegida: solo esa mesa y vuelta a su concejo', () => {
    preparar({ codigo: '33044-002-A' });
    TestBed.inject(Sesion).iniciar('t', 'Luis', 'APODERADO');
    const f = TestBed.createComponent(MiMesa);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('h1')!.textContent).toBe('Mesa 33044-002-A');
    expect([...el.querySelectorAll('h2')].filter((h) => h.textContent?.startsWith('Mesa ')).length).toBe(1);
    expect(el.querySelector('a.volver')!.getAttribute('href')).toBe('/concejos/33044');
    expect(el.textContent).toContain('Apoderado');
    const enviar = Array.from(el.querySelectorAll('a.boton')).map((a) => a.getAttribute('href'));
    expect(enviar).toContain('/mesa/33044-002-A/participacion/12');
  });
});
