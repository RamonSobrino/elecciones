import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { AVISO_COORDINACION, MisMesas } from '../dominio/modelos';
import { ALMACEN_ENVIOS } from '../envios/almacen-envios';
import { AlmacenMemoria } from '../envios/almacen-memoria';
import { CANAL_ENVIO } from '../envios/canal-envio';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { Escrutinio } from './escrutinio';
import { Participacion } from './participacion';

const mesas: MisMesas = {
  candidaturas: [
    { siglas: 'PSOE', nombre: 'Partido', orden: 1 },
    { siglas: 'PP', nombre: 'Otro', orden: 2 },
  ],
  mesas: [
    {
      codigo: 'M1',
      concejo: 'C',
      circunscripcion: 'X',
      colegio: 'Cole',
      censo: 100,
      bloqueados: ['ESCRUTINIO', 'PARTICIPACION_14'],
      datosCoordinacion: {
        ESCRUTINIO: { votantes: 50, votosBlancos: 2, votosNulos: 3, votosCandidaturas: { PSOE: 30, PP: 15 } },
        PARTICIPACION_14: { votantes: 41 },
      },
    },
  ],
};

function preparar(data: Record<string, unknown>, params: Record<string, string>) {
  const cola = { encolar: vi.fn(), procesar: vi.fn(), envios: () => [] };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: ALMACEN_ENVIOS, useValue: new AlmacenMemoria() },
      { provide: CANAL_ENVIO, useValue: {} },
      { provide: ColaEnvios, useValue: cola },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { data, paramMap: { get: (k: string) => params[k] ?? null } } },
      },
    ],
  });
  const api = TestBed.inject(ApiServidor);
  api.mesas.set(mesas);
  vi.spyOn(api, 'refrescar').mockResolvedValue();
  return cola;
}

describe('Datos fijados por coordinación', () => {
  it('escrutinio bloqueado: solo lectura con los valores de coordinación y sin poder enviar', async () => {
    const cola = preparar({ tipo: 'ESCRUTINIO' }, { codigo: 'M1' });
    const f = TestBed.createComponent(Escrutinio);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain(AVISO_COORDINACION);
    expect(el.querySelectorAll('input:not([type=file]), textarea').length).toBe(0);
    expect(el.textContent).toContain('30');
    expect(el.textContent).toContain('50');
    expect(el.textContent).not.toContain('Revisar y enviar');
    await (f.componentInstance as any).confirmar();
    (f.componentInstance as any).revisar();
    expect(cola.encolar).not.toHaveBeenCalled();
  });

  it('participación: la hora bloqueada muestra el valor y no se puede reenviar; otra hora sigue abierta', async () => {
    const cola = preparar({}, { codigo: 'M1', hora: '14' });
    const f = TestBed.createComponent(Participacion);
    f.detectChanges();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain(AVISO_COORDINACION);
    expect(el.textContent).toContain('41');
    expect(el.querySelector('input')).toBeNull();
    await (f.componentInstance as any).confirmar();
    expect(cola.encolar).not.toHaveBeenCalled();

    (f.componentInstance as any).elegirHora(16);
    f.detectChanges();
    expect(el.textContent).not.toContain(AVISO_COORDINACION);
    expect(el.querySelector('input')).not.toBeNull();
  });
});
