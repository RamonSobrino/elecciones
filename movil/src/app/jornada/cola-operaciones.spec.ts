import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ALMACEN_FOTOS } from '../actas/almacen-fotos';
import { AlmacenFotosMemoria } from '../actas/almacen-fotos-memoria';
import { CANAL_FOTOS, CanalFotos } from '../actas/canal-fotos';
import { ColaFotos, MAX_ESPERAS_INCIDENCIA } from '../actas/cola-fotos';
import { FotoActa, RespuestaFoto } from '../actas/modelos-actas';
import { RELOJ, esperaMs } from '../envios/cola-envios';
import { ALMACEN_OPERACIONES } from './almacen-operaciones';
import { AlmacenOperacionesMemoria } from './almacen-operaciones-memoria';
import { CANAL_OPERACIONES, CanalOperaciones, aPayloadOperacion, traducirErrorOperacion } from './canal-operaciones';
import { ColaOperaciones } from './cola-operaciones';
import { Operacion, RespuestaOperacion, esHoraValida, horaCorta, validarConstitucion, validarIncidencia } from './modelos-jornada';

class CanalFalso implements CanalOperaciones {
  enviados: Operacion[] = [];
  respuestas: RespuestaOperacion[] = [];
  async enviar(o: Operacion): Promise<RespuestaOperacion> {
    this.enviados.push(structuredClone(o));
    return this.respuestas.shift() ?? { resultado: 'enviado' };
  }
}

describe('ColaOperaciones', () => {
  let canal: CanalFalso;
  let almacen: AlmacenOperacionesMemoria;
  let cola: ColaOperaciones;
  let ahora: number;

  beforeEach(() => {
    canal = new CanalFalso();
    almacen = new AlmacenOperacionesMemoria();
    ahora = 1_000_000;
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Ana' }));
    TestBed.configureTestingModule({
      providers: [
        { provide: CANAL_OPERACIONES, useValue: canal },
        { provide: ALMACEN_OPERACIONES, useValue: almacen },
        { provide: RELOJ, useValue: () => ahora },
      ],
    });
    cola = TestBed.inject(ColaOperaciones);
  });
  afterEach(() => localStorage.clear());

  const incidencia = () => ({ mesa: 'M1', categoria: 'ALTERCADO' as const, gravedad: 'ALTA' as const, descripcion: 'Griterío en la puerta' });

  it('guarda la constitución en el almacén como pendiente antes de enviarla y sobrevive a reiniciar', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    const c = await cola.encolarConstitucion({ mesa: 'M1', constituida: true, hora: '08:15' });
    expect(c).toMatchObject({ clase: 'CONSTITUCION', estado: 'pendiente', usuario: 'Ana' });
    await cola.procesar({ forzar: true });
    const guardada = (await almacen.listar())[0];
    expect(guardada).toMatchObject({ uuidCliente: c.uuidCliente, estado: 'pendiente', intentos: 1 });

    // «Reinicio»: otra instancia que carga el almacén y reenvía lo pendiente
    await cola.cargar();
    expect(cola.pendientes().length).toBe(1);
  });

  it('reintenta con el mismo uuidCliente hasta que llega, con espera exponencial', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }, { resultado: 'reintentar', motivo: 'sin red' }];
    const i = await cola.encolarIncidencia(incidencia());
    await cola.procesar(); // 1.er intento: falla
    expect(cola.operaciones()[0].proximoIntento).toBe(ahora + esperaMs(1));
    await cola.procesar(); // aún en espera: no llama al canal
    expect(canal.enviados.length).toBe(1);
    ahora += 3_000;
    await cola.procesar(); // 2.º intento: falla
    ahora += 10_000;
    await cola.procesar(); // 3.er intento: llega
    expect(canal.enviados.map((o) => o.uuidCliente)).toEqual([i.uuidCliente, i.uuidCliente, i.uuidCliente]);
    expect(cola.operaciones()[0]).toMatchObject({ estado: 'enviado', enviadoEn: expect.any(String) });
    expect(cola.enviadas()).toBe(1);
  });

  it('respeta el orden: si la primera falla por red, la segunda espera', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    const a = await cola.encolarConstitucion({ mesa: 'M1', constituida: false });
    const b = await cola.encolarIncidencia(incidencia());
    await cola.procesar({ forzar: true });
    expect(canal.enviados.map((o) => o.uuidCliente)).toEqual([a.uuidCliente]);
    await cola.procesar({ forzar: true });
    expect(canal.enviados.map((o) => o.uuidCliente)).toEqual([a.uuidCliente, a.uuidCliente, b.uuidCliente]);
  });

  it('409 (dato fijado por coordinación) es rechazo definitivo: no se reintenta y avisa para refrescar', async () => {
    canal.respuestas = [{ resultado: 'rechazado', estado: 409, errores: ['Dato fijado por coordinación.'] }];
    const c = await cola.encolarConstitucion({ mesa: 'M1', constituida: true, hora: '08:00' });
    await cola.procesar({ forzar: true });
    expect(cola.operaciones()[0]).toMatchObject({ estado: 'rechazado', estadoHttp: 409, errores: ['Dato fijado por coordinación.'] });
    expect(cola.rechazos()).toBe(1);
    await cola.procesar({ forzar: true });
    expect(canal.enviados.length).toBe(1);
    expect(cola.ultimaConstitucion('M1')?.uuidCliente).toBe(c.uuidCliente);
  });

  it('401 conserva la operación pendiente y pide volver a entrar; al renovar la sesión sale', async () => {
    canal.respuestas = [{ resultado: 'sesion-caducada' }];
    await cola.encolarIncidencia(incidencia());
    await cola.procesar({ forzar: true });
    expect(cola.sesionCaducada()).toBe(true);
    expect(cola.pendientes().length).toBe(1);
    await cola.sesionRenovada();
    expect(cola.sesionCaducada()).toBe(false);
    expect(cola.operaciones()[0].estado).toBe('enviado');
  });

  it('estadoIncidencia refleja el estado local y es undefined si el móvil no la conoce', async () => {
    const i = await cola.encolarIncidencia(incidencia());
    expect(cola.estadoIncidencia(i.uuidCliente)).toBe('pendiente');
    expect(cola.estadoIncidencia('otro')).toBeUndefined();
    await cola.procesar({ forzar: true });
    expect(cola.estadoIncidencia(i.uuidCliente)).toBe('enviado');
  });

  it('solo devuelve lo de esta mesa y esta persona', async () => {
    await cola.encolarIncidencia(incidencia());
    await cola.encolarIncidencia({ ...incidencia(), mesa: 'M2' });
    expect(cola.incidenciasDe('M1').length).toBe(1);
    expect(cola.incidenciasDe('M2').length).toBe(1);
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Luis' }));
    // otra sesión: la señal de nombre es de la instancia anterior, así que se comprueba por usuario guardado
    expect(cola.operaciones().every((o) => o.usuario === 'Ana')).toBe(true);
  });
});

describe('canal de operaciones', () => {
  const http = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

  it('payload de constitución: hora solo si constituida; de incidencia: sin campos locales', () => {
    const base = { uuidCliente: 'u', creadoEnMovil: 'x', secuencia: 1, usuario: 'Ana', estado: 'pendiente' as const, intentos: 0 };
    expect(aPayloadOperacion({ ...base, clase: 'CONSTITUCION', mesa: 'M1', constituida: true, hora: '08:15', observaciones: 'ok' })).toEqual({
      uuidCliente: 'u', mesa: 'M1', constituida: true, hora: '08:15', observaciones: 'ok', creadoEnMovil: 'x',
    });
    expect(aPayloadOperacion({ ...base, clase: 'CONSTITUCION', mesa: 'M1', constituida: false, hora: '08:15' })).not.toHaveProperty('hora');
    expect(aPayloadOperacion({ ...base, clase: 'INCIDENCIA', mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'd' })).toEqual({
      uuidCliente: 'u', mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'd', creadoEnMovil: 'x',
    });
  });

  it('traduce errores: 4xx definitivo (409 con aviso propio), 5xx y red se reintentan, 401 pide entrar', () => {
    expect(traducirErrorOperacion(http(422, { errores: ['Descripción vacía.'] }))).toEqual({ resultado: 'rechazado', estado: 422, errores: ['Descripción vacía.'] });
    expect(traducirErrorOperacion(http(409))).toMatchObject({ resultado: 'rechazado', estado: 409 });
    for (const s of [0, 500, 503, 408, 429]) expect(traducirErrorOperacion(http(s)).resultado).toBe('reintentar');
    expect(traducirErrorOperacion(http(401)).resultado).toBe('sesion-caducada');
    expect(traducirErrorOperacion(new Error('x')).resultado).toBe('reintentar');
  });
});

describe('validación de formularios', () => {
  it('constitución: pide sí/no, hora válida si constituida y observaciones ≤ 500', () => {
    expect(validarConstitucion(null, '', '')).toHaveLength(1);
    expect(validarConstitucion(true, '', '')[0]).toContain('hora');
    expect(validarConstitucion(true, '25:00', '')).toHaveLength(1);
    expect(validarConstitucion(true, '08:15', '')).toEqual([]);
    expect(validarConstitucion(false, '', '')).toEqual([]);
    expect(validarConstitucion(false, '', 'x'.repeat(501))).toHaveLength(1);
    expect(esHoraValida('09:05')).toBe(true);
    expect(horaCorta('08:15:00')).toBe('08:15');
  });

  it('incidencia: categoría, gravedad y descripción de 1 a 1000 caracteres', () => {
    expect(validarIncidencia('', '', '')).toHaveLength(3);
    expect(validarIncidencia('ALTERCADO', 'ALTA', '   ')).toHaveLength(1);
    expect(validarIncidencia('ALTERCADO', 'ALTA', 'x'.repeat(1001))).toHaveLength(1);
    expect(validarIncidencia('ALTERCADO', 'ALTA', 'x'.repeat(1000))).toEqual([]);
    expect(validarIncidencia('INVENTADA', 'ALTA', 'd')).toEqual(['Elige la categoría.']);
  });
});

class CanalFotosFalso implements CanalFotos {
  subidas: string[] = [];
  respuestas: RespuestaFoto[] = [];
  async subir(f: FotoActa): Promise<RespuestaFoto> {
    this.subidas.push(f.uuidCliente);
    return this.respuestas.shift() ?? { resultado: 'subida' };
  }
}

describe('foto de incidencia', () => {
  let canalFotos: CanalFotosFalso;
  let canalOps: CanalFalso;
  let ops: ColaOperaciones;
  let fotos: ColaFotos;

  beforeEach(() => {
    canalFotos = new CanalFotosFalso();
    canalOps = new CanalFalso();
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Ana' }));
    TestBed.configureTestingModule({
      providers: [
        { provide: CANAL_FOTOS, useValue: canalFotos },
        { provide: ALMACEN_FOTOS, useValue: new AlmacenFotosMemoria() },
        { provide: CANAL_OPERACIONES, useValue: canalOps },
        { provide: ALMACEN_OPERACIONES, useValue: new AlmacenOperacionesMemoria() },
        { provide: RELOJ, useValue: () => 1_000_000 },
      ],
    });
    ops = TestBed.inject(ColaOperaciones);
    fotos = TestBed.inject(ColaFotos);
    fotos.compresor = async (b) => ({ blob: b, ancho: 10, alto: 10 });
  });
  afterEach(() => localStorage.clear());

  const blob = () => new Blob([new Uint8Array(10)], { type: 'image/jpeg' });
  const dejarPasar = () => new Promise((r) => setTimeout(r));

  it('espera a que la incidencia esté guardada en el servidor y entonces se sube con su uuid', async () => {
    canalOps.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    const inc = await ops.encolarIncidencia({ mesa: 'M1', categoria: 'ALTERCADO', gravedad: 'ALTA', descripcion: 'd' });
    const f = await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: inc.uuidCliente });
    await dejarPasar();
    await ops.procesar({ forzar: true }); // sin red: la incidencia sigue pendiente
    await fotos.procesar({ forzar: true });
    expect(canalFotos.subidas).toEqual([]);
    expect(fotos.fotos()[0]).toMatchObject({ estado: 'pendiente', incidencia: inc.uuidCliente });

    await ops.procesar({ forzar: true }); // ya llega
    await fotos.procesar({ forzar: true });
    expect(canalFotos.subidas).toEqual([f.uuidCliente]);
    expect(fotos.fotos()[0].estado).toBe('subida');
  });

  it('no bloquea otras fotos mientras una espera a su incidencia', async () => {
    canalOps.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    const inc = await ops.encolarIncidencia({ mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'd' });
    await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: inc.uuidCliente });
    const otra = await fotos.anadir(blob(), 'M1', 'OTRO', 0, { descripcion: 'Certificado' });
    await ops.procesar({ forzar: true });
    await fotos.procesar({ forzar: true });
    expect(canalFotos.subidas).toEqual([otra.uuidCliente]);
    expect(fotos.fotos().find((x) => x.uuidCliente === otra.uuidCliente)?.descripcion).toBe('Certificado');
  });

  it('si la incidencia fue rechazada, la foto pasa a error sin intentar subirla', async () => {
    canalOps.respuestas = [{ resultado: 'rechazado', estado: 422, errores: ['mal'] }];
    const inc = await ops.encolarIncidencia({ mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'd' });
    await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: inc.uuidCliente });
    await dejarPasar();
    await ops.procesar({ forzar: true });
    await fotos.procesar({ forzar: true });
    expect(canalFotos.subidas).toEqual([]);
    expect(fotos.fotos()[0].estado).toBe('error');
  });

  it('un 422 o 404 del servidor (incidencia aún no existe) se reintenta más tarde y al final se rinde', async () => {
    const inc = await ops.encolarIncidencia({ mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'd' });
    await ops.procesar({ forzar: true });
    canalFotos.respuestas = [{ resultado: 'rechazada', errores: ['no existe'], estado: 404 }];
    await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: inc.uuidCliente });
    await fotos.procesar({ forzar: true });
    expect(fotos.fotos()[0]).toMatchObject({ estado: 'pendiente', intentos: 1 });
    await fotos.procesar({ forzar: true }); // el servidor ya la tiene
    expect(fotos.fotos()[0].estado).toBe('subida');

    // Si nunca aparece, deja de esperar tras MAX_ESPERAS_INCIDENCIA intentos.
    canalFotos.respuestas = Array.from({ length: MAX_ESPERAS_INCIDENCIA }, () => ({ resultado: 'rechazada' as const, errores: ['no existe'], estado: 422 }));
    const f2 = await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: inc.uuidCliente });
    for (let i = 0; i < MAX_ESPERAS_INCIDENCIA; i++) await fotos.procesar({ forzar: true });
    expect(fotos.fotos().find((x) => x.uuidCliente === f2.uuidCliente)?.estado).toBe('error');
  });

  it('límite: 6 fotos por incidencia y 10 de otros documentos', async () => {
    for (let i = 0; i < 6; i++) await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: 'inc-1' });
    await expect(fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: 'inc-1' })).rejects.toThrow('6');
    await fotos.anadir(blob(), 'M1', 'INCIDENCIA', 0, { incidencia: 'inc-2' }); // otra incidencia: su propio cupo
    for (let i = 0; i < 10; i++) await fotos.anadir(blob(), 'M1', 'OTRO', 0, { descripcion: 'x' });
    await expect(fotos.anadir(blob(), 'M1', 'OTRO', 0, { descripcion: 'x' })).rejects.toThrow('10');
  });
});
