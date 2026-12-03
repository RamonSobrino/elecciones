import { TestBed } from '@angular/core/testing';
import { DatosEnvio, Envio, RespuestaCanal } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from './almacen-envios';
import { AlmacenMemoria } from './almacen-memoria';
import { CANAL_ENVIO, CanalEnvio } from './canal-envio';
import { ColaEnvios, RELOJ, esperaMs } from './cola-envios';

class CanalFalso implements CanalEnvio {
  enviados: string[] = [];
  consultas: string[] = [];
  respuestas: RespuestaCanal[] = [];
  estado: RespuestaCanal = { resultado: 'aceptado' };
  porDefecto: RespuestaCanal = { resultado: 'enviado', version: 1 };

  async enviar(e: Envio): Promise<RespuestaCanal> {
    this.enviados.push(e.uuidCliente);
    return this.respuestas.shift() ?? this.porDefecto;
  }
  async consultarEstado(uuid: string): Promise<RespuestaCanal> {
    this.consultas.push(uuid);
    return this.estado;
  }
}

describe('ColaEnvios', () => {
  let canal: CanalFalso;
  let almacen: AlmacenMemoria;
  let cola: ColaEnvios;
  let ahora: number;

  const datos = (votantes: number, tipo: DatosEnvio['tipo'] = 'PARTICIPACION_14'): DatosEnvio => ({
    mesa: '33-044-01-001-A',
    tipo,
    votantes,
  });

  beforeEach(() => {
    canal = new CanalFalso();
    almacen = new AlmacenMemoria();
    ahora = 1_000_000;
    TestBed.configureTestingModule({
      providers: [
        { provide: CANAL_ENVIO, useValue: canal },
        { provide: ALMACEN_ENVIOS, useValue: almacen },
        { provide: RELOJ, useValue: () => ahora },
      ],
    });
    cola = TestBed.inject(ColaEnvios);
  });

  it('encola y envía un escrutinio municipal con su tipo y las siglas municipales', async () => {
    const e = await cola.encolar({
      mesa: '33-044-01-001-A',
      tipo: 'ESCRUTINIO_MUNICIPAL',
      votantes: 10,
      votosBlancos: 1,
      votosNulos: 1,
      votosCandidaturas: { PSOE: 5, AV: 3 },
    });
    expect(e.tipo).toBe('ESCRUTINIO_MUNICIPAL');
    await cola.procesar({ forzar: true });
    expect(canal.enviados).toEqual([e.uuidCliente]);
    expect(cola.envios()[0].estado).toBe('enviado');
    expect(cola.envios()[0].votosCandidaturas).toEqual({ PSOE: 5, AV: 3 });
  });

  it('mantiene el orden con los dos escrutinios de una mesa en la cola offline', async () => {
    const a = await cola.encolar({ mesa: 'M1', tipo: 'ESCRUTINIO', votantes: 0, votosBlancos: 0, votosNulos: 0, votosCandidaturas: {} });
    const m = await cola.encolar({ mesa: 'M1', tipo: 'ESCRUTINIO_MUNICIPAL', votantes: 0, votosBlancos: 0, votosNulos: 0, votosCandidaturas: {} });
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    await cola.procesar({ forzar: true });
    expect(canal.enviados).toEqual([a.uuidCliente]);
    expect(cola.pendientes().map((e) => e.tipo)).toEqual(['ESCRUTINIO', 'ESCRUTINIO_MUNICIPAL']);
    await cola.procesar({ forzar: true });
    expect(canal.enviados.slice(1)).toEqual([a.uuidCliente, m.uuidCliente]);
    expect(cola.pendientes()).toEqual([]);
  });

  it('guarda el envío en local como pendiente, con uuid y fecha, antes de enviar', async () => {
    const e = await cola.encolar(datos(10));
    expect(e.estado).toBe('pendiente');
    expect(e.uuidCliente).toMatch(/^[0-9a-f-]{36}$/);
    expect(e.creadoEnMovil).toBeTruthy();
    expect((await almacen.listar())[0].uuidCliente).toBe(e.uuidCliente);
    expect(canal.enviados).toEqual([]);
  });

  it('201 y 200 (duplicado) dejan el envío como enviado con su versión', async () => {
    canal.respuestas = [{ resultado: 'enviado', version: 2 }];
    const e = await cola.encolar(datos(10));
    await cola.procesar();
    const guardado = (await almacen.listar())[0];
    expect(guardado.uuidCliente).toBe(e.uuidCliente);
    expect(guardado.estado).toBe('enviado');
    expect(guardado.version).toBe(2);
  });

  it('un fallo de red lo deja pendiente y se reintenta después con el mismo uuid', async () => {
    const e = await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    await cola.procesar();
    let g = (await almacen.listar())[0];
    expect(g.estado).toBe('pendiente');
    expect(g.intentos).toBe(1);
    expect(g.ultimoError).toBe('sin red');

    // Dentro de la espera no se reintenta...
    await cola.procesar();
    expect(canal.enviados).toHaveLength(1);
    // ...pasada la espera, sí.
    ahora += esperaMs(1) + 1;
    await cola.procesar();
    g = (await almacen.listar())[0];
    expect(canal.enviados).toEqual([e.uuidCliente, e.uuidCliente]);
    expect(g.estado).toBe('enviado');
  });

  it('forzar reintenta aunque falte espera', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'x' }];
    await cola.procesar();
    await cola.procesar({ forzar: true });
    expect(canal.enviados).toHaveLength(2);
    expect((await almacen.listar())[0].estado).toBe('enviado');
  });

  it('la espera es exponencial con tope', () => {
    expect(esperaMs(1)).toBe(2000);
    expect(esperaMs(2)).toBe(4000);
    expect(esperaMs(3)).toBe(8000);
    expect(esperaMs(50)).toBe(5 * 60_000);
  });

  it('un rechazo (422...) queda rechazado con sus mensajes y no se reintenta', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'rechazado', errores: ['Las sumas no cuadran'] }];
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('rechazado');
    expect(g.errores).toEqual(['Las sumas no cuadran']);
    ahora += 10 * 60_000;
    await cola.procesar({ forzar: true });
    expect(canal.enviados).toHaveLength(1);
  });

  it('401 conserva el envío pendiente y avisa de que hay que volver a entrar', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'sesion-caducada' }];
    await cola.procesar();
    expect((await almacen.listar())[0].estado).toBe('pendiente');
    expect(cola.sesionCaducada()).toBe(true);
    await cola.sesionRenovada();
    expect(cola.sesionCaducada()).toBe(false);
    expect((await almacen.listar())[0].estado).toBe('enviado');
  });

  it('envía de uno en uno en orden de creación y se detiene ante un fallo de red', async () => {
    const a = await cola.encolar(datos(1));
    const b = await cola.encolar(datos(2));
    const c = await cola.encolar(datos(3, 'PARTICIPACION_18'));
    await cola.procesar();
    expect(canal.enviados).toEqual([a.uuidCliente, b.uuidCliente, c.uuidCliente]);

    const d = await cola.encolar(datos(4));
    const e = await cola.encolar(datos(5));
    canal.enviados = [];
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    await cola.procesar();
    expect(canal.enviados).toEqual([d.uuidCliente]); // e espera su turno
    ahora += 10_000;
    canal.enviados = [];
    await cola.procesar();
    expect(canal.enviados).toEqual([d.uuidCliente, e.uuidCliente]);
  });

  it('un rechazo no bloquea los envíos siguientes', async () => {
    await cola.encolar(datos(1));
    const b = await cola.encolar(datos(2));
    canal.respuestas = [{ resultado: 'rechazado', errores: ['mal'] }];
    await cola.procesar();
    expect(canal.enviados).toHaveLength(2);
    expect((await almacen.listar()).find((x) => x.uuidCliente === b.uuidCliente)?.estado).toBe('enviado');
  });

  it('202: queda aceptado y se consulta su estado hasta que se guarda', async () => {
    const e = await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'aceptado' }];
    await cola.procesar();
    expect((await almacen.listar())[0].estado).toBe('aceptado');
    expect(canal.consultas).toEqual([e.uuidCliente]); // aún ACEPTADO (o endpoint inexistente)
    expect((await almacen.listar())[0].estado).toBe('aceptado');

    canal.estado = { resultado: 'enviado', version: 3 };
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('enviado');
    expect(g.version).toBe(3);
    expect(canal.enviados).toHaveLength(1); // no se vuelve a enviar
  });

  it('un envío aceptado puede acabar rechazado', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'aceptado' }];
    await cola.procesar();
    canal.estado = { resultado: 'rechazado', errores: ['Los votantes superan el censo'] };
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('rechazado');
    expect(g.errores).toEqual(['Los votantes superan el censo']);
    expect(canal.enviados).toHaveLength(1);
  });

  it('enviado sin versión (200/202 sin cuerpo con versión) se acepta', async () => {
    canal.respuestas = [{ resultado: 'enviado' }];
    await cola.encolar(datos(10));
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('enviado');
    expect(g.version).toBeUndefined();
  });

  it('si el canal lanza una excepción lo trata como reintentar', async () => {
    await cola.encolar(datos(10));
    canal.enviar = async () => {
      throw new Error('boom');
    };
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('pendiente');
    expect(g.ultimoError).toBe('boom');
  });

  const MOTIVO = 'Este dato lo ha introducido coordinación y ya no se puede modificar desde la app.';

  it('un 409 al enviar marca el envío rechazado con el motivo, no lo reintenta y avisa del rechazo', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'rechazado', errores: [MOTIVO] }];
    expect(cola.rechazos()).toBe(0);
    await cola.procesar({ forzar: true });
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('rechazado');
    expect(g.errores).toEqual([MOTIVO]);
    expect(g.proximoIntento).toBeUndefined();
    expect(cola.rechazos()).toBe(1);
    await cola.procesar({ forzar: true });
    await cola.procesar({ forzar: true });
    expect(canal.enviados).toHaveLength(1); // no se reintenta
  });

  it('RECHAZADO al consultar el estado del envío aceptado lo marca rechazado con motivo y avisa', async () => {
    await cola.encolar(datos(10));
    canal.respuestas = [{ resultado: 'aceptado' }];
    await cola.procesar();
    canal.estado = { resultado: 'rechazado', errores: [MOTIVO] };
    await cola.procesar();
    const g = (await almacen.listar())[0];
    expect(g.estado).toBe('rechazado');
    expect(g.errores).toEqual([MOTIVO]);
    expect(cola.rechazos()).toBe(1);
    await cola.procesar();
    expect(canal.consultas).toHaveLength(2); // ya no se consulta más
    expect(canal.enviados).toHaveLength(1);
  });
});
