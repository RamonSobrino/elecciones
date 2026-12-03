import { Component, computed, input } from '@angular/core';
import { Asturias, Candidatura } from '../modelo';
import { filasResultado, formatoNumero, formatoPorcentaje, votosValidos } from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

@Component({
  selector: 'app-resultados',
  template: `
    <section class="tarjeta">
      <h2>Resultados de Asturias</h2>
      <div class="tabla-scroll">
        <table class="tabla">
          <thead>
            <tr><th>Candidatura</th><th class="num">Votos</th><th class="num">% válidos</th><th class="num">Escaños</th></tr>
          </thead>
          <tbody>
            @for (f of filas(); track f.siglas) {
              <tr>
                <td>
                  <span class="muestra" [style.background]="f.color"></span><strong>{{ f.siglas }}</strong>
                  <span class="suave"> {{ f.nombre }}</span>
                </td>
                <td class="num">{{ f.votos }}</td>
                <td class="num">{{ f.pct }}</td>
                <td class="num"><strong>{{ f.escanos }}</strong></td>
              </tr>
            }
            <tr class="tenue"><td>Votos en blanco</td><td class="num">{{ extra().blancos }}</td><td class="num">{{ extra().pctBlancos }}</td><td></td></tr>
            <tr class="tenue"><td>Votos nulos</td><td class="num">{{ extra().nulos }}</td><td></td><td></td></tr>
            <tr class="total"><td>Votos válidos</td><td class="num">{{ extra().validos }}</td><td></td><td class="num">{{ extra().escanos }}</td></tr>
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class Resultados {
  readonly asturias = input.required<Asturias>();
  readonly candidaturas = input.required<Candidatura[]>();

  protected readonly filas = computed(() =>
    filasResultado(this.asturias(), this.candidaturas(), this.asturias().escanos).map((f) => ({
      ...f,
      color: colorCandidatura(f.siglas),
      votos: formatoNumero(f.votos),
      pct: formatoPorcentaje(f.pct),
    })),
  );

  protected readonly extra = computed(() => {
    const a = this.asturias();
    const validos = votosValidos(a);
    return {
      blancos: formatoNumero(a.blancos),
      pctBlancos: formatoPorcentaje(validos > 0 ? (100 * a.blancos) / validos : 0),
      nulos: formatoNumero(a.nulos),
      validos: formatoNumero(validos),
      escanos: Object.values(a.escanos ?? {}).reduce((x, y) => x + y, 0),
    };
  });
}
