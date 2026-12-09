import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ALMACEN_FOTOS } from './almacen-fotos';
import { AlmacenFotosMemoria } from './almacen-fotos-memoria';
import { CANAL_FOTOS, CanalFotos, traducirErrorFoto } from './canal-fotos';
import { ColaFotos } from './cola-fotos';
import { CALIDADES_REINTENTO, comprimirConLimite, dimensionesDestino } from './compresion';
import { FotoActa, LIMITE_FOTOS, RespuestaFoto, fotosContadas } from './modelos-actas';
import { RELOJ, esperaMs } from '../envios/cola-envios';
import { Sesion } from '../nucleo/sesion';

const blob = (n: number) => new Blob([new Uint8Array(n)], { type: 'image/jpeg' });

describe('compresión', () => {
  it('reduce el lado mayor a 2000 px manteniendo la proporción', () => {
    expect(dimensionesDestino(4000, 3000)).toEqual({ ancho: 2000, alto: 1500 });
    expect(dimensionesDestino(3000, 4000)).toEqual({ ancho: 1500, alto: 2000 });
  });

  it('no amplía imágenes pequeñas', () => {
    expect(dimensionesDestino(800, 600)).toEqual({ ancho: 800, alto: 600 });
    expect(dimensionesDestino(2000, 1000)).toEqual({ ancho: 2000, alto: 1000 });
  });

  it('nunca da 0 px', () => {
    expect(dimensionesDestino(100000, 1)).toEqual({ ancho: 2000, alto: 1 });
  });

  it('codifica a calidad 0,8 y no repite si cabe', async () => {
    const llamadas: number[] = [];
    const r = await comprimirConLimite({ ancho: 4000, alto: 3000 }, async (_w, _h, q) => (llamadas.push(q), blob(500_000)));
    expect(llamadas).toEqual([0.8]);
    expect(r).toMatchObject({ ancho: 2000, alto: 1500 });
  });

  it('si pasa de 8 MB baja la calidad hasta que cabe', async () => {
    const llamadas: number[] = [];
    const r = await comprimirConLimite({ ancho: 4000, alto: 3000 }, async (_w, _h, q) => {
      llamadas.push(q);
      return blob(q > 0.6 ? 9 * 1024 * 1024 : 1000);
    });
    expect(llamadas).toEqual([0.8, CALIDADES_REINTENTO[0], CALIDADES_REINTENTO[1]]);
    expect(r.blob.size).toBe(1000);
  });

  it('si ni así cabe, reduce el tamaño; y si nada sirve, falla', async () => {
    const dims: number[] = [];
    const r = await comprimirConLimite({ ancho: 4000, alto: 3000 }, async (w) => (dims.push(w), blob(w > 1000 ? 9 * 1024 * 1024 : 10)));
    expect(r.ancho).toBeLessThanOrEqual(1000);
    await expect(comprimirConLimite({ ancho: 10, alto: 10 }, async () => blob(9 * 1024 * 1024))).rejects.toThrow();
  });
});

describe('traducción de errores HTTP', () => {
  const http = (status: number, error?: unknown) => new HttpErrorResponse({ status, error });

  it('4xx definitivo con el motivo del servidor', () => {
    expect(traducirErrorFoto(http(422, { errores: ['Máximo 6 fotos.'] }))).toEqual({ resultado: 'rechazada', estado: 422, errores: ['Máximo 6 fotos.'] });
    expect(traducirErrorFoto(http(415))).toMatchObject({ resultado: 'rechazada' });
    expect(traducirErrorFoto(http(413))).toMatchObject({ resultado: 'rechazada' });
    expect(traducirErrorFoto(http(403))).toMatchObject({ resultado: 'rechazada' });
  });

  it('5xx, red, 408 y 429 se reintentan; 401 pide entrar de nuevo', () => {
    for (const s of [0, 500, 502, 503, 408, 429]) expect(traducirErrorFoto(http(s)).resultado).toBe('reintentar');
    expect(traducirErrorFoto(http(401)).resultado).toBe('sesion-caducada');
    expect(traducirErrorFoto(new Error('x')).resultado).toBe('reintentar');
  });
});

describe('límite de fotos', () => {
  it('cuenta lo del servidor (o lo subido en local, lo mayor) más lo pendiente', () => {
    expect(fotosContadas(2, [{ estado: 'pendiente' }, { estado: 'error' }])).toBe(3);
    expect(fotosContadas(0, [{ estado: 'subida' }, { estado: 'subida' }, { estado: 'pendiente' }])).toBe(3);
    expect(fotosContadas(1, [{ estado: 'subida' }])).toBe(1);
  });
});

class CanalFalso implements CanalFotos {
  subidas: string[] = [];
  respuestas: RespuestaFoto[] = [];
  async subir(f: FotoActa): Promise<RespuestaFoto> {
    this.subidas.push(f.uuidCliente);
    return this.respuestas.shift() ?? { resultado: 'subida' };
  }
}

describe('ColaFotos', () => {
  let canal: CanalFalso;
  let almacen: AlmacenFotosMemoria;
  let cola: ColaFotos;
  let ahora: number;

  beforeEach(() => {
    canal = new CanalFalso();
    almacen = new AlmacenFotosMemoria();
    ahora = 1_000_000;
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Ana' }));
    TestBed.configureTestingModule({
      providers: [
        { provide: CANAL_FOTOS, useValue: canal },
        { provide: ALMACEN_FOTOS, useValue: almacen },
        { provide: RELOJ, useValue: () => ahora },
      ],
    });
    cola = TestBed.inject(ColaFotos);
    cola.compresor = async (b) => ({ blob: b, ancho: 100, alto: 50 });
  });
  afterEach(() => localStorage.clear());

  const anadir = async (mesa = 'M1', tipo: 'ESCRUTINIO' | 'ESCRUTINIO_MUNICIPAL' = 'ESCRUTINIO', servidor = 0) => {
    const f = await cola.anadir(blob(10), mesa, tipo, servidor);
    await cola.procesar({ forzar: true });
    return f;
  };

  it('guarda la foto en el almacén como pendiente antes de subirla y sobrevive a reiniciar', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'sin red' }];
    const f = await anadir();
    const guardada = (await almacen.listar())[0];
    expect(guardada).toMatchObject({ uuidCliente: f.uuidCliente, estado: 'pendiente', intentos: 1, usuario: 'Ana' });
    expect(guardada.blob.size).toBe(10);
    // nueva instancia: lee del almacén
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: CANAL_FOTOS, useValue: canal },
        { provide: ALMACEN_FOTOS, useValue: almacen },
        { provide: RELOJ, useValue: () => ahora },
      ],
    });
    const otra = TestBed.inject(ColaFotos);
    await otra.cargar();
    expect(otra.fotos().map((x) => x.uuidCliente)).toEqual([f.uuidCliente]);
  });

  it('201/200: queda subida y avisa para refrescar', async () => {
    const f = await anadir();
    expect(cola.fotos()[0]).toMatchObject({ uuidCliente: f.uuidCliente, estado: 'subida' });
    expect(cola.subidas()).toBe(1);
  });

  it('fallo temporal: sigue pendiente, espera exponencial y respeta la espera salvo forzar', async () => {
    canal.respuestas = [
      { resultado: 'reintentar', motivo: 'sin red' },
      { resultado: 'reintentar', motivo: 'sin red' },
    ];
    await anadir();
    expect(cola.fotos()[0]).toMatchObject({ estado: 'pendiente', intentos: 1, proximoIntento: ahora + esperaMs(1) });
    await cola.procesar(); // aún no toca
    expect(canal.subidas.length).toBe(1);
    ahora += esperaMs(1) + 1;
    await cola.procesar();
    expect(cola.fotos()[0]).toMatchObject({ intentos: 2, proximoIntento: ahora + esperaMs(2) });
    expect(esperaMs(2)).toBe(2 * esperaMs(1));
    await cola.procesar({ forzar: true });
    expect(cola.fotos()[0].estado).toBe('subida');
  });

  it('error 4xx: definitivo, con el motivo, y no se reintenta', async () => {
    canal.respuestas = [{ resultado: 'rechazada', errores: ['Formato no admitido.'] }];
    await anadir();
    expect(cola.fotos()[0]).toMatchObject({ estado: 'error', errores: ['Formato no admitido.'] });
    await cola.procesar({ forzar: true });
    expect(canal.subidas.length).toBe(1);
    await cola.reintentar(cola.fotos()[0].uuidCliente);
    await cola.procesar({ forzar: true });
    expect(cola.fotos()[0].estado).toBe('subida');
  });

  it('sube de una en una y en orden; un fallo detiene el resto', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'x' }];
    const a = await cola.anadir(blob(1), 'M1', 'ESCRUTINIO', 0);
    const b = await cola.anadir(blob(2), 'M1', 'ESCRUTINIO', 0);
    await cola.procesar({ forzar: true });
    expect(canal.subidas[0]).toBe(a.uuidCliente);
    await cola.procesar({ forzar: true });
    expect(cola.fotos().map((f) => f.estado)).toEqual(['subida', 'subida']);
    expect(canal.subidas.indexOf(a.uuidCliente)).toBeLessThan(canal.subidas.lastIndexOf(b.uuidCliente));
  });

  it('sesión caducada: conserva pendiente y levanta el aviso', async () => {
    canal.respuestas = [{ resultado: 'sesion-caducada' }];
    await anadir();
    expect(cola.sesionCaducada()).toBe(true);
    expect(cola.fotos()[0].estado).toBe('pendiente');
    await cola.sesionRenovada();
    expect(cola.fotos()[0].estado).toBe('subida');
  });

  it('límite de 6 por mesa y tipo contando las del servidor y las pendientes', async () => {
    canal.respuestas = Array.from({ length: 10 }, () => ({ resultado: 'reintentar', motivo: 'x' }) as RespuestaFoto);
    for (let i = 0; i < 4; i++) await anadir('M1', 'ESCRUTINIO', 2); // 2 en servidor + 4 pendientes = 6
    expect(cola.contadas('M1', 'ESCRUTINIO', 2)).toBe(LIMITE_FOTOS);
    await expect(cola.anadir(blob(1), 'M1', 'ESCRUTINIO', 2)).rejects.toThrow(/6 fotos/);
    // otro tipo y otra mesa tienen su propio límite
    await expect(cola.anadir(blob(1), 'M1', 'ESCRUTINIO_MUNICIPAL', 0)).resolves.toBeDefined();
    await expect(cola.anadir(blob(1), 'M2', 'ESCRUTINIO', 0)).resolves.toBeDefined();
  });

  it('solo quita del móvil lo subido o fallido, nunca lo pendiente', async () => {
    canal.respuestas = [{ resultado: 'reintentar', motivo: 'x' }];
    const p = await anadir();
    await cola.quitar(p.uuidCliente);
    expect(cola.fotos().length).toBe(1);
    await cola.procesar({ forzar: true });
    await cola.quitar(p.uuidCliente);
    expect(cola.fotos().length).toBe(0);
    expect((await almacen.listar()).length).toBe(0);
  });

  it('cada usuario ve solo sus fotos', async () => {
    await anadir();
    expect(cola.deMesa('M1', 'ESCRUTINIO').length).toBe(1);
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Luis' }));
    TestBed.inject(Sesion).iniciar('t2', 'Luis');
    expect(cola.deMesa('M1', 'ESCRUTINIO').length).toBe(0);
  });
});
