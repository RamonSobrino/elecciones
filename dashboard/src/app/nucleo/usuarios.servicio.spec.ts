import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import { interceptorAutenticacion } from './interceptor';
import { Sesion } from './sesion';
import { Usuario, datosVacios } from './usuarios';
import { UsuariosServicio } from './usuarios.servicio';

const URL = `${environment.urlApi}/coordinacion`;

const usuario = (id: number, extra: Partial<Usuario> = {}): Usuario => ({
  id, usuario: `u${id}`, perfil: 'INTERVENTOR', nombre: `N${id}`, apellidos: '', dni: null, telefono: null, email: null, notas: null,
  activo: true, debeCambiarPassword: false, mesas: [], concejos: [], ...extra,
});

describe('UsuariosServicio', () => {
  let http: HttpTestingController;
  let s: UsuariosServicio;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    http = TestBed.inject(HttpTestingController);
    s = TestBed.inject(UsuariosServicio);
  });
  afterEach(() => TestBed.inject(Sesion).cerrar());

  const lista = () => http.expectOne((x) => x.url === `${URL}/usuarios` && x.method === 'GET');

  it('carga con página, tamaño y filtros, y el token', () => {
    s.filtrar({ q: ' ana ', perfil: 'APODERADO', concejo: '33002' });
    const r = lista();
    expect(r.request.headers.get('Authorization')).toBe('Bearer tok');
    expect(r.request.params.get('q')).toBe('ana');
    expect(r.request.params.get('perfil')).toBe('APODERADO');
    expect(r.request.params.get('concejo')).toBe('33002');
    expect(r.request.params.get('page')).toBe('0');
    expect(r.request.params.get('size')).toBe('25');
    expect(s.cargando()).toBe(true);
    r.flush({ contenido: [usuario(1)], total: 1 });
    expect(s.resultado().total).toBe(1);
    expect(s.cargando()).toBe(false);
  });

  it('no manda filtros vacíos y cambiar un filtro vuelve a la página 0', () => {
    s.cargar();
    lista().flush({ contenido: [], total: 80 });
    expect(s.totalPaginas()).toBe(4);
    s.irAPagina(2);
    const p = lista();
    expect(p.request.params.get('page')).toBe('2');
    expect(p.request.params.has('q')).toBe(false);
    p.flush({ contenido: [], total: 80 });
    s.filtrar({ perfil: 'INTERVENTOR' });
    const f = lista();
    expect(f.request.params.get('page')).toBe('0');
    f.flush({ contenido: [], total: 10 });
    expect(s.pagina()).toBe(0);
  });

  it('no sale de rango al paginar', () => {
    s.cargar();
    lista().flush({ contenido: [], total: 10 });
    s.irAPagina(5);
    s.irAPagina(-1);
    http.expectNone((x) => x.url === `${URL}/usuarios`);
    expect(s.pagina()).toBe(0);
  });

  it('ignora la respuesta de una petición antigua', () => {
    s.filtrar({ q: 'a' });
    const vieja = lista();
    s.filtrar({ q: 'ab' });
    const nueva = lista();
    nueva.flush({ contenido: [usuario(2)], total: 1 });
    vieja.flush({ contenido: [usuario(1)], total: 1 });
    expect(s.resultado().contenido[0].id).toBe(2);
  });

  it('muestra el error de la API al cargar', () => {
    s.cargar();
    lista().flush({ errores: ['Sin permiso.'] }, { status: 403, statusText: 'Forbidden' });
    expect(s.error()).toBe('Sin permiso.');
    expect(s.cargando()).toBe(false);
  });

  it('crea un usuario: cuerpo, clave temporal y recarga la lista', async () => {
    const p = s.crear({ ...datosVacios(), usuario: ' ana.l ', perfil: 'APODERADO', nombre: ' Ana ', telefono: '600112233' });
    const r = http.expectOne((x) => x.url === `${URL}/usuarios` && x.method === 'POST');
    expect(r.request.body).toEqual({
      usuario: 'ana.l', perfil: 'APODERADO', nombre: 'Ana', apellidos: '', dni: null, telefono: '600112233', email: null, notas: null,
    });
    r.flush({ usuario: usuario(9, { usuario: 'ana.l', perfil: 'APODERADO' }), passwordTemporal: 'Kx7mP3qR9z' }, { status: 201, statusText: 'Created' });
    const creado = await p;
    expect(creado.passwordTemporal).toBe('Kx7mP3qR9z');
    lista().flush({ contenido: [creado.usuario], total: 1 });
  });

  it('un usuario repetido (409) da el mensaje del servidor', async () => {
    const p = s.crear({ ...datosVacios(), usuario: 'ana', nombre: 'Ana' });
    http.expectOne((x) => x.method === 'POST').flush({ errores: ['Ya existe un usuario «ana».'] }, { status: 409, statusText: 'Conflict' });
    await expect(p).rejects.toSatisfy((e) => mensajeDeError(e) === 'Ya existe un usuario «ana».');
  });

  it('reenviar la contraseña devuelve la clave y marca "debe cambiar" en la fila', async () => {
    s.cargar();
    lista().flush({ contenido: [usuario(4)], total: 1 });
    const p = s.reenviarPassword(4);
    const r = http.expectOne(`${URL}/usuarios/4/reenviar-password`);
    expect(r.request.method).toBe('POST');
    r.flush({ passwordTemporal: 'AbCd3fGh7J' });
    await expect(p).resolves.toBe('AbCd3fGh7J');
    expect(s.resultado().contenido[0].debeCambiarPassword).toBe(true);
  });

  it('si reenviar falla no cambia la fila y propaga el error', async () => {
    s.cargar();
    lista().flush({ contenido: [usuario(4)], total: 1 });
    const p = s.reenviarPassword(4);
    http.expectOne(`${URL}/usuarios/4/reenviar-password`).flush({ errores: ['No se puede reenviar.'] }, { status: 403, statusText: 'Forbidden' });
    await expect(p).rejects.toSatisfy((e) => mensajeDeError(e) === 'No se puede reenviar.');
    expect(s.resultado().contenido[0].debeCambiarPassword).toBe(false);
  });

  it('guardar datos, mesas y concejos usa los PUT y actualiza la fila', async () => {
    s.cargar();
    lista().flush({ contenido: [usuario(4)], total: 1 });

    const d = s.guardarDatos(4, { nombre: 'Nuevo', apellidos: 'Ap', dni: '', telefono: '', email: '', notas: '' }, false);
    const rd = http.expectOne(`${URL}/usuarios/4`);
    expect(rd.request.method).toBe('PUT');
    expect(rd.request.body).toMatchObject({ nombre: 'Nuevo', apellidos: 'Ap', dni: null, activo: false });
    rd.flush(usuario(4, { nombre: 'Nuevo', activo: false }));
    await d;
    expect(s.resultado().contenido[0].nombre).toBe('Nuevo');

    const m = s.asignarMesa(4, 'M1');
    const rm = http.expectOne(`${URL}/usuarios/4/mesa`);
    expect(rm.request.method).toBe('PUT');
    expect(rm.request.body).toEqual({ mesa: 'M1' });
    rm.flush(usuario(4, { mesas: [{ codigo: 'M1', concejo: 'Aller', colegio: 'C' }] }));
    await m;
    expect(s.resultado().contenido[0].mesas.length).toBe(1);

    const q = s.asignarMesa(4, null);
    const rq = http.expectOne(`${URL}/usuarios/4/mesa`);
    expect(rq.request.body).toEqual({ mesa: null });
    rq.flush(usuario(4, { mesas: [] }));
    await q;
    expect(s.resultado().contenido[0].mesas.length).toBe(0);

    const c = s.guardarConcejos(4, ['33001']);
    const rc = http.expectOne(`${URL}/usuarios/4/concejos`);
    expect(rc.request.body).toEqual({ concejos: ['33001'] });
    rc.flush(usuario(4));
    await c;
  });

  it('carga los concejos una sola vez y las mesas de un concejo', async () => {
    const a = s.cargarConcejos();
    http.expectOne(`${URL}/concejos`).flush([{ ine: '33001', nombre: 'Allande', circunscripcion: 'Occidental', mesas: 5 }]);
    await a;
    await s.cargarConcejos();
    http.expectNone(`${URL}/concejos`);
    expect(s.concejos().length).toBe(1);

    const m = s.mesasDeConcejo('33001');
    const r = http.expectOne((x) => x.url === `${URL}/mesas`);
    expect(r.request.params.get('concejo')).toBe('33001');
    r.flush([{ codigo: 'M1', concejo: 'Allande', colegio: 'C', asignadoA: [] }]);
    expect((await m)[0].codigo).toBe('M1');
  });
});

describe('UsuariosServicio: zonas del coordinador de zona', () => {
  it('PUT /usuarios/{id}/zonas con {zonas}', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(withInterceptors([interceptorAutenticacion])), provideHttpClientTesting()] });
    TestBed.inject(Sesion).iniciar('tok', 'Coordinación');
    const http = TestBed.inject(HttpTestingController);
    const s = TestBed.inject(UsuariosServicio);
    const p = s.guardarZonas(7, [1, 4]);
    const r = http.expectOne(`${URL}/usuarios/7/zonas`);
    expect(r.request.method).toBe('PUT');
    expect(r.request.body).toEqual({ zonas: [1, 4] });
    r.flush(usuario(7, { perfil: 'COORDINADOR_ZONA', zonas: [{ id: 1, nombre: 'Gijón' }] }));
    expect((await p).zonas).toHaveLength(1);
    TestBed.inject(Sesion).cerrar();
  });
});
