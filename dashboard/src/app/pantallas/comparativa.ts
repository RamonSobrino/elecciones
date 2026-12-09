import { Component, computed, input } from '@angular/core';
import { Comparativa } from '../modelo';
import { formatoNumero, formatoPorcentaje } from '../nucleo/calculos';
import { claseDiferencia, filasComparativa, flechaDiferencia, textoDiferencia } from '../nucleo/jornada';

/** Participación actual frente a la referencia (2023) a la misma hora, con la diferencia en puntos. */
@Component({
  selector: 'app-comparativa',
  template: `
    <div class="tabla-scroll">
      <table class="tabla compacta tabla-comparativa">
        <caption class="visualmente-oculto">Participación frente a {{ eleccion() }}</caption>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            <th scope="col" class="num">Ahora</th>
            <th scope="col" class="num">{{ eleccion() }}</th>
            <th scope="col" class="num">Diferencia</th>
            <th scope="col" class="num">Mesas</th>
          </tr>
        </thead>
        <tbody>
          @for (f of filas(); track f.hora) {
            <tr>
              <th scope="row">{{ f.texto }}</th>
              <td class="num">{{ f.actual === null ? '—' : pct(f.actual) }}</td>
              <td class="num">{{ f.referencia === null ? '—' : pct(f.referencia) }}</td>
              <td class="num">
                @if (f.diferencia !== null) {
                  <span [class]="'dif ' + clase(f.diferencia)"><span aria-hidden="true">{{ flecha(f.diferencia) }}</span> {{ texto(f.diferencia) }}</span>
                } @else if (f.sinReferencia) {
                  <span class="suave">sin referencia</span>
                } @else {
                  <span class="suave">—</span>
                }
              </td>
              <td class="num">{{ num(f.mesasInformadas) }}</td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class ComparativaTabla {
  readonly comparativa = input<Comparativa | null | undefined>(null);

  protected readonly eleccion = computed(() => this.comparativa()?.eleccion ?? 'Autonómicas 2023');
  protected readonly filas = computed(() => filasComparativa(this.comparativa()));
  protected pct = (n: number) => formatoPorcentaje(n);
  protected num = formatoNumero;
  protected clase = claseDiferencia;
  protected flecha = flechaDiferencia;
  protected texto = (d: number) => textoDiferencia(d) ?? '';
}
