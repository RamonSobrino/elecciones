import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { MisMesas } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from '../envios/almacen-envios';
import { AlmacenMemoria } from '../envios/almacen-memoria';
import { CANAL_ENVIO } from '../envios/canal-envio';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { MiMesa } from './mi-mesa';

function crear(datos: MisMesas) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ALMACEN_ENVIOS, useValue: new AlmacenMemoria() },
      { provide: CANAL_ENVIO, useValue: {} },
      { provide: ColaEnvios, useValue: { encolar: vi.fn(), procesar: vi.fn(), envios: () => [] } },
      { provide: ActivatedRoute, useValue: { snapshot: { data: {}, paramMap: { get: () => null } } } },
    ],
  });
  const api = TestBed.inject(ApiServidor);
  api.mesas.set(datos);
  vi.spyOn(api, 'refrescar').mockResolvedValue();
  const f = TestBed.createComponent(MiMesa);
  f.detectChanges();
  return f;
}

describe('Mi mesa (interventor)', () => {
  it('sin mesa muestra el aviso de que contacte con coordinación', () => {
    const f = crear({ candidaturas: [], mesas: [] });
    const t = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('Aún no tienes mesa asignada. Contacta con coordinación.');
  });

  it('con una mesa la muestra y no el aviso', () => {
    const f = crear({
      candidaturas: [],
      mesas: [{ codigo: 'M1', concejo: 'C', circunscripcion: 'X', colegio: 'Cole', censo: 100, bloqueados: [], datosCoordinacion: {} }],
    });
    const t = (f.nativeElement as HTMLElement).textContent ?? '';
    expect(t).toContain('Mesa M1');
    expect(t).not.toContain('Aún no tienes mesa');
  });
});
