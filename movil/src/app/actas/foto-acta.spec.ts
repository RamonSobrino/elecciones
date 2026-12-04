import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ALMACEN_FOTOS } from './almacen-fotos';
import { AlmacenFotosMemoria } from './almacen-fotos-memoria';
import { CANAL_FOTOS } from './canal-fotos';
import { ColaFotos } from './cola-fotos';
import { FotoActaComponente } from './foto-acta';
import { FotoActa } from './modelos-actas';

const foto = (n: number, estado: FotoActa['estado'], extra: Partial<FotoActa> = {}): FotoActa => ({
  uuidCliente: `u${n}`,
  mesa: 'M1',
  tipo: 'ESCRUTINIO',
  usuario: 'Ana',
  blob: new Blob([new Uint8Array(150_000)]),
  bytes: 150_000,
  ancho: 100,
  alto: 100,
  creadaEnMovil: '2026-12-03T10:00:00Z',
  secuencia: n,
  estado,
  intentos: 0,
  ...extra,
});

describe('FotoActaComponente', () => {
  const revocadas: string[] = [];

  beforeEach(() => {
    revocadas.length = 0;
    let i = 0;
    URL.createObjectURL = () => `blob:fake-${++i}`;
    URL.revokeObjectURL = (u) => void revocadas.push(u);
    localStorage.setItem('interventores.sesion', JSON.stringify({ token: 't', nombre: 'Ana' }));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ALMACEN_FOTOS, useValue: new AlmacenFotosMemoria() },
        { provide: CANAL_FOTOS, useValue: { subir: vi.fn() } },
      ],
    });
  });
  afterEach(() => localStorage.clear());

  function montar(fotos: FotoActa[], enServidor = 0) {
    const cola = TestBed.inject(ColaFotos);
    (cola as any)._fotos.set(fotos);
    const f = TestBed.createComponent(FotoActaComponente);
    f.componentRef.setInput('mesa', 'M1');
    f.componentRef.setInput('tipo', 'ESCRUTINIO');
    f.componentRef.setInput('enServidor', enServidor);
    f.detectChanges();
    return f;
  }

  it('ofrece cámara (capture) y galería, y muestra el contador', () => {
    const f = montar([]);
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelector('input[capture="environment"][accept="image/*"]')).toBeTruthy();
    expect(el.querySelectorAll('input[type=file]:not([capture])').length).toBe(1);
    expect(el.textContent).toContain('Hacer foto del acta');
    expect(el.textContent).toContain('Elegir de la galería');
    expect(el.textContent).toContain('0 de 6 fotos');
  });

  it('muestra miniaturas con su estado: subida, pendiente y error con motivo', () => {
    const f = montar([
      foto(1, 'subida'),
      foto(2, 'pendiente', { ultimoError: 'Sin conexión con el servidor.' }),
      foto(3, 'error', { errores: ['El servidor no admite este formato de imagen.'] }),
    ]);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.querySelectorAll('img').length).toBe(3);
    expect(el.textContent).toContain('Subida');
    expect(el.textContent).toContain('Pendiente de subir');
    expect(el.textContent).toContain('Sin conexión con el servidor.');
    expect(el.textContent).toContain('El servidor no admite este formato de imagen.');
    expect(el.textContent).toContain('2 de 6 fotos');
    expect(el.textContent).toContain('Reintentar');
  });

  it('cuenta las del servidor y desactiva los botones al llegar a 6; no muestra fotos de otra mesa', () => {
    const f = montar([foto(1, 'pendiente'), { ...foto(2, 'pendiente'), mesa: 'M2' }], 5);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('6 de 6 fotos');
    expect(el.querySelectorAll('img').length).toBe(1);
    expect([...el.querySelectorAll('button.boton')].every((b) => (b as HTMLButtonElement).disabled)).toBe(true);
  });

  it('libera las URLs de las miniaturas al quitar una foto y al destruir', async () => {
    const f = montar([foto(1, 'subida'), foto(2, 'subida')]);
    const cola = TestBed.inject(ColaFotos);
    await cola.quitar('u1');
    f.detectChanges();
    TestBed.tick();
    expect(revocadas).toEqual(['blob:fake-1']);
    f.destroy();
    expect(revocadas).toContain('blob:fake-2');
  });
});
