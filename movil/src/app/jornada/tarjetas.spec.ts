import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { ALMACEN_FOTOS } from '../actas/almacen-fotos';
import { AlmacenFotosMemoria } from '../actas/almacen-fotos-memoria';
import { CANAL_FOTOS } from '../actas/canal-fotos';
import { ColaFotos } from '../actas/cola-fotos';
import { Mesa } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from '../envios/almacen-envios';
import { AlmacenMemoria } from '../envios/almacen-memoria';
import { CANAL_ENVIO } from '../envios/canal-envio';
import { ApiServidor } from '../nucleo/api-servidor';
import { MiMesa } from '../pantallas/mi-mesa';
import { ALMACEN_OPERACIONES } from './almacen-operaciones';
import { AlmacenOperacionesMemoria } from './almacen-operaciones-memoria';
import { CANAL_OPERACIONES } from './canal-operaciones';
import { ColaOperaciones } from './cola-operaciones';
import { CATEGORIAS, ETIQUETA_CATEGORIA } from './modelos-jornada';
import { OtrosDocumentos } from './otros-documentos';
import { TarjetaConstitucion } from './tarjeta-constitucion';
import { TarjetaIncidencias } from './tarjeta-incidencias';

const mesa = (extra: Partial<Mesa> = {}): Mesa => ({ codigo: 'M1', concejo: 'C', circunscripcion: 'X', colegio: 'Cole', censo: 100, ...extra });

function preparar(sesion = { token: 't', nombre: 'Ana' } as Record<string, unknown>) {
  localStorage.clear();
  localStorage.setItem('interventores.sesion', JSON.stringify(sesion));
  const canalOps = { enviar: vi.fn().mockResolvedValue({ resultado: 'enviado' }) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ALMACEN_OPERACIONES, useValue: new AlmacenOperacionesMemoria() },
      { provide: CANAL_OPERACIONES, useValue: canalOps },
      { provide: ALMACEN_FOTOS, useValue: new AlmacenFotosMemoria() },
      { provide: CANAL_FOTOS, useValue: { subir: vi.fn().mockResolvedValue({ resultado: 'subida' }) } },
      { provide: ALMACEN_ENVIOS, useValue: new AlmacenMemoria() },
      { provide: CANAL_ENVIO, useValue: {} },
      { provide: ActivatedRoute, useValue: { snapshot: { data: {}, paramMap: { get: () => null } } } },
    ],
  });
  const api = TestBed.inject(ApiServidor);
  vi.spyOn(api, 'refrescarIncidencias').mockResolvedValue();
  vi.spyOn(api, 'refrescar').mockResolvedValue();
  return { api, canalOps };
}

const clic = (el: HTMLElement, selector: string) => (el.querySelector(selector) as HTMLElement).click();
const escribir = (el: HTMLElement, selector: string, valor: string) => {
  const c = el.querySelector(selector) as HTMLInputElement;
  c.value = valor;
  c.dispatchEvent(new Event('input'));
};
const botonCon = (el: HTMLElement, texto: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;
const vaciar = () => new Promise((r) => setTimeout(r));

describe('Tarjeta de constitución', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
  });
  afterEach(() => localStorage.clear());

  function montar(m: Mesa) {
    const f = TestBed.createComponent(TarjetaConstitucion);
    f.componentRef.setInput('mesa', m);
    f.detectChanges();
    return f;
  }

  it('sin dato muestra el formulario con la hora actual por defecto y la foto opcional del acta', () => {
    preparar();
    const f = montar(mesa());
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('¿Se ha constituido la mesa?');
    expect(el.textContent).toContain('Sin enviar');
    expect(el.textContent).toContain('Foto del acta de constitución');
    clic(el, '.opcion:first-child'); // Sí
    f.detectChanges();
    const hora = (el.querySelector('#hora-constitucion') as HTMLInputElement).value;
    expect(hora).toMatch(/^\d\d:\d\d$/);
  });

  it('valida: sin elegir sí/no no guarda; constituida sin hora tampoco', async () => {
    preparar();
    const f = montar(mesa());
    const el: HTMLElement = f.nativeElement;
    const cola = TestBed.inject(ColaOperaciones);
    botonCon(el, 'Guardar constitución').click();
    f.detectChanges();
    expect(el.textContent).toContain('Indica si la mesa se ha constituido.');
    clic(el, '.opcion:first-child');
    f.detectChanges();
    escribir(el, '#hora-constitucion', '');
    botonCon(el, 'Guardar constitución').click();
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('hora de constitución');
    expect(cola.operaciones().length).toBe(0);
  });

  it('guarda en la cola local y la envía con el uuid generado; luego muestra lo enviado', async () => {
    const { canalOps } = preparar();
    const f = montar(mesa());
    const el: HTMLElement = f.nativeElement;
    clic(el, '.opcion:first-child');
    f.detectChanges();
    escribir(el, '#hora-constitucion', '08:20');
    escribir(el, '#obs-constitucion', 'Faltaba un vocal');
    botonCon(el, 'Guardar constitución').click();
    await vaciar();
    await f.whenStable();
    f.detectChanges();
    const cola = TestBed.inject(ColaOperaciones);
    expect(cola.operaciones()).toHaveLength(1);
    expect(canalOps.enviar).toHaveBeenCalledWith(expect.objectContaining({ clase: 'CONSTITUCION', mesa: 'M1', constituida: true, hora: '08:20', observaciones: 'Faltaba un vocal' }));
    expect(el.textContent).toContain('Constituida a las 08:20');
    expect(el.textContent).toContain('Enviado');
    expect(botonCon(el, 'Corregir')).toBeTruthy();
  });

  it('muestra lo ya guardado en el servidor y permite corregir', () => {
    preparar();
    const f = montar(mesa({ constitucion: { constituida: true, hora: '08:05:00', observaciones: 'Todo bien', deCoordinacion: false } }));
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('Constituida a las 08:05');
    expect(el.textContent).toContain('Todo bien');
    expect(el.querySelector('#hora-constitucion')).toBeNull();
    botonCon(el, 'Corregir').click();
    f.detectChanges();
    expect((el.querySelector('#hora-constitucion') as HTMLInputElement).value).toBe('08:05');
  });

  it('fijada por coordinación: solo lectura, sin formulario ni botón de corregir', () => {
    preparar();
    const f = montar(mesa({ constitucion: { constituida: false, observaciones: 'Sin vocales', deCoordinacion: true } }));
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('No constituida');
    expect(el.textContent).toContain('Dato fijado por coordinación');
    expect(el.querySelector('.opciones')).toBeNull();
    expect(botonCon(el, 'Corregir')).toBeUndefined();
    expect(botonCon(el, 'Guardar constitución')).toBeUndefined();
  });

  it('un 409 al enviar deja el motivo a la vista y vuelve a ofrecer el formulario si no hay dato', async () => {
    const { canalOps } = preparar();
    canalOps.enviar.mockResolvedValue({ resultado: 'rechazado', estado: 409, errores: ['Dato fijado por coordinación.'] });
    const f = montar(mesa());
    const el: HTMLElement = f.nativeElement;
    clic(el, '.opcion:last-child'); // No
    f.detectChanges();
    botonCon(el, 'Guardar constitución').click();
    await vaciar();
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('Dato fijado por coordinación.');
  });
});

describe('Tarjeta de incidencias', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
  });
  afterEach(() => localStorage.clear());

  function montar(m: Mesa = mesa()) {
    const f = TestBed.createComponent(TarjetaIncidencias);
    f.componentRef.setInput('mesa', m);
    f.detectChanges();
    return f;
  }

  it('pide refrescar las incidencias al abrir', () => {
    const { api } = preparar();
    montar();
    expect(api.refrescarIncidencias).toHaveBeenCalled();
  });

  it('ofrece las 10 categorías con etiquetas legibles y las 3 gravedades', () => {
    preparar();
    const f = montar();
    const el: HTMLElement = f.nativeElement;
    botonCon(el, 'Nueva incidencia').click();
    f.detectChanges();
    const opciones = [...el.querySelectorAll('#cat-incidencia option')].map((o) => o.textContent?.trim());
    expect(opciones).toHaveLength(11); // marcador + 10
    for (const c of CATEGORIAS) expect(opciones).toContain(ETIQUETA_CATEGORIA[c]);
    expect(CATEGORIAS).toHaveLength(10);
    expect(ETIQUETA_CATEGORIA.FALTA_PAPELETAS_SOBRES).toBe('Faltan papeletas o sobres');
    expect([...el.querySelectorAll('.opciones button')].map((b) => b.textContent?.trim())).toEqual(['Baja', 'Media', 'Alta']);
  });

  it('valida el formulario antes de guardar', async () => {
    preparar();
    const f = montar();
    const el: HTMLElement = f.nativeElement;
    botonCon(el, 'Nueva incidencia').click();
    f.detectChanges();
    botonCon(el, 'Enviar incidencia').click();
    await f.whenStable();
    f.detectChanges();
    expect(el.textContent).toContain('Elige la categoría.');
    expect(el.textContent).toContain('Elige la gravedad.');
    expect(el.textContent).toContain('Describe lo que pasa.');
    expect(TestBed.inject(ColaOperaciones).operaciones()).toHaveLength(0);
  });

  it('guarda la incidencia y deja sus fotos ligadas al mismo uuid, esperando a que la incidencia llegue', async () => {
    const { canalOps } = preparar();
    canalOps.enviar.mockResolvedValue({ resultado: 'reintentar', motivo: 'sin red' });
    const fotos = TestBed.inject(ColaFotos);
    fotos.compresor = async (b) => ({ blob: b, ancho: 10, alto: 10 });
    const f = montar();
    const el: HTMLElement = f.nativeElement;
    botonCon(el, 'Nueva incidencia').click();
    f.detectChanges();
    const sel = el.querySelector('#cat-incidencia') as HTMLSelectElement;
    sel.value = 'ALTERCADO';
    sel.dispatchEvent(new Event('change'));
    clic(el, '.opciones .grav-ALTA');
    escribir(el, '#desc-incidencia', 'Discusión en la puerta del colegio');
    // una foto del navegador
    const archivo = new File([new Uint8Array(20)], 'f.jpg', { type: 'image/jpeg' });
    const entrada = el.querySelectorAll('input[type=file]')[1] as HTMLInputElement;
    Object.defineProperty(entrada, 'files', { value: [archivo], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    f.detectChanges();
    expect(el.querySelectorAll('.previas img')).toHaveLength(1);
    botonCon(el, 'Enviar incidencia').click();
    await vaciar();
    await f.whenStable();
    f.detectChanges();

    const ops = TestBed.inject(ColaOperaciones).operaciones();
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ clase: 'INCIDENCIA', categoria: 'ALTERCADO', gravedad: 'ALTA', estado: 'pendiente' });
    expect(fotos.fotos()).toHaveLength(1);
    expect(fotos.fotos()[0]).toMatchObject({ tipo: 'INCIDENCIA', incidencia: ops[0].uuidCliente, estado: 'pendiente' });
    // La lista local ya la muestra como pendiente, con su foto
    expect(el.textContent).toContain('Altercado');
    expect(el.textContent).toContain('Pendiente de enviar');
    expect(el.textContent).toContain('1 foto(s)');
    // y el formulario se cerró y quedó limpio
    expect(el.querySelector('#cat-incidencia')).toBeNull();
  });

  it('lista mis incidencias de esta mesa con estado y la nota de coordinación', () => {
    const { api } = preparar();
    api.incidencias.set([
      { id: 1, uuidCliente: 'a', mesa: 'M1', categoria: 'ALTERCADO', gravedad: 'ALTA', descripcion: 'Ruido', estado: 'EN_GESTION', nota: 'Avisada la policía local' },
      { id: 2, uuidCliente: 'b', mesa: 'M1', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'Falta un bolígrafo', estado: 'RESUELTA', nota: null },
      { id: 3, uuidCliente: 'c', mesa: 'M9', categoria: 'OTRA', gravedad: 'BAJA', descripcion: 'De otra mesa', estado: 'ABIERTA' },
    ]);
    const f = montar();
    const t = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('En gestión');
    expect(t).toContain('Resuelta');
    expect(t).toContain('Coordinación: Avisada la policía local');
    expect(t).not.toContain('De otra mesa');
  });

  it('cuenta las fotos que el servidor ya tiene de la incidencia (campo fotos de /mis-incidencias)', () => {
    const { api } = preparar();
    api.incidencias.set([
      { id: 1, uuidCliente: 'a', mesa: 'M1', categoria: 'ALTERCADO', gravedad: 'ALTA', descripcion: 'Ruido', estado: 'ABIERTA', nota: null, fotos: 2 },
    ]);
    const t = (montar().nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('2 foto(s)');
  });

  it('el botón actualizar vuelve a pedir las incidencias', async () => {
    const { api } = preparar();
    const f = montar();
    (api.refrescarIncidencias as ReturnType<typeof vi.fn>).mockClear();
    botonCon(f.nativeElement, 'Actualizar incidencias').click();
    await f.whenStable();
    expect(api.refrescarIncidencias).toHaveBeenCalledTimes(1);
  });
});

describe('Otros documentos', () => {
  beforeEach(() => {
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => undefined;
  });
  afterEach(() => localStorage.clear());

  it('no deja hacer fotos sin descripción y las sube de tipo OTRO con ella', async () => {
    preparar();
    const fotos = TestBed.inject(ColaFotos);
    fotos.compresor = async (b) => ({ blob: b, ancho: 10, alto: 10 });
    const f = TestBed.createComponent(OtrosDocumentos);
    f.componentRef.setInput('mesa', mesa());
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(botonCon(el, 'Hacer foto del documento').disabled).toBe(true);
    expect(el.textContent).toContain('Escribe qué documento es');

    escribir(el, '#desc-documento', 'Certificación de la mesa');
    f.detectChanges();
    expect(botonCon(el, 'Hacer foto del documento').disabled).toBe(false);
    expect(el.textContent).toContain('0 de 10 fotos');

    const entrada = el.querySelector('input[type=file]:not([capture])') as HTMLInputElement;
    Object.defineProperty(entrada, 'files', { value: [new File([new Uint8Array(5)], 'a.jpg')], configurable: true });
    entrada.dispatchEvent(new Event('change'));
    await vaciar();
    await f.whenStable();
    f.detectChanges();
    expect(fotos.fotos()[0]).toMatchObject({ tipo: 'OTRO', descripcion: 'Certificación de la mesa' });
    expect(el.textContent).toContain('Certificación de la mesa');
  });
});

describe('Mi mesa con las tarjetas nuevas y perfiles de coordinación', () => {
  afterEach(() => localStorage.clear());

  const render = (perfil: string, mesas: Mesa[]) => {
    preparar({ token: 't', nombre: 'Coord', perfil });
    const api = TestBed.inject(ApiServidor);
    api.mesas.set({ candidaturas: [], mesas });
    vi.spyOn(api, 'misMesas').mockResolvedValue({ candidaturas: [], mesas });
    const f = TestBed.createComponent(MiMesa);
    f.detectChanges();
    return f.nativeElement as HTMLElement;
  };

  it('el interventor ve constitución, incidencias y otros documentos de su mesa', () => {
    const t = render('INTERVENTOR', [mesa()]).textContent ?? '';
    expect(t).toContain('Constitución de la mesa');
    expect(t).toContain('Incidencias');
    expect(t).toContain('Otros documentos');
  });

  it('COORDINADOR_ZONA y COORDINACION no rompen la pantalla: sin mesas, solo el aviso', () => {
    for (const perfil of ['COORDINADOR_ZONA', 'COORDINACION']) {
      TestBed.resetTestingModule();
      const t = render(perfil, []).textContent ?? '';
      expect(t).toContain('Aún no tienes mesa asignada');
      expect(t).not.toContain('Constitución de la mesa');
    }
    TestBed.resetTestingModule();
    expect(render('COORDINADOR_ZONA', []).textContent).toContain('Coordinador de zona');
  });
});
