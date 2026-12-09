import { Component, computed, input } from '@angular/core';
import { Circunscripcion, Asturias } from '../modelo';
import { resumenConcejos } from '../nucleo/ayuntamientos';
import { formatoNumero, formatoPorcentaje, participaciones, progresoEscrutinio, progresoMunicipal } from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

/** Para el coordinador de zona (sin hemiciclo ni reparto autonómico): su zona en cifras y los concejales de sus ayuntamientos. */
@Component({
  selector: 'app-resumen-zona',
  template: `
    <section class="tarjeta" aria-labelledby="rz-titulo">
      <h2 id="rz-titulo">Resumen de tu zona</h2>
      <p class="suave">El hemiciclo y el reparto autonómico son de toda Asturias y no se muestran a la coordinación de zona.</p>
      <div class="datos-ficha">
        <div class="dato"><span class="dato-valor">{{ num(d().mesas) }}</span><span class="suave">mesas · {{ num(asturias().censo) }} electores</span></div>
        <div class="dato"><span class="dato-valor">{{ pct(d().autonomico.pctMesas) }}</span><span class="suave">escrutado autonómico · {{ d().autonomico.mesas }}/{{ d().mesas }} mesas</span></div>
        <div class="dato"><span class="dato-valor">{{ pct(d().municipal.pctMesas) }}</span><span class="suave">escrutado municipal · {{ d().municipal.mesas }}/{{ d().mesas }} mesas</span></div>
        @for (h of d().horas; track h.hora) {
          <div class="dato">
            <span class="dato-valor">{{ h.pct }}</span>
            <span class="suave">participación {{ h.hora }} h · {{ h.mesas }}/{{ d().mesas }} mesas</span>
          </div>
        }
      </div>
    </section>

    <section class="tarjeta" aria-labelledby="rz-concejales">
      <h2 id="rz-concejales">Concejales por ayuntamiento</h2>
      <div class="tabla-scroll">
        <table class="tabla compacta">
          <thead>
            <tr>
              <th scope="col">Concejo</th>
              <th scope="col" class="num">% escrutado municipal</th>
              <th scope="col">Más votada</th>
              <th scope="col">Concejales</th>
            </tr>
          </thead>
          <tbody>
            @for (r of filas(); track r.clave) {
              <tr>
                <th scope="row">{{ r.nombre }}</th>
                <td class="num">{{ pct(r.pctEscrutado) }}</td>
                <td>
                  @if (r.lider; as l) { <span class="muestra" [style.background]="color(l.siglas)"></span>{{ l.siglas }} {{ pct(l.pct) }} }
                  @else { <span class="suave">sin votos</span> }
                </td>
                <td>
                  <span class="fichas compactas">
                    @for (x of r.reparto; track x.siglas) {
                      <span class="ficha" [style.background]="color(x.siglas)">{{ x.siglas }} {{ x.concejales }}</span>
                    } @empty {
                      <span class="suave">{{ r.concejales === null ? 'sin concejales' : '—' }}</span>
                    }
                  </span>
                </td>
              </tr>
            } @empty {
              <tr><td colspan="4" class="suave">Sin concejos en tu zona.</td></tr>
            }
          </tbody>
        </table>
      </div>
    </section>
  `,
})
export class ResumenZona {
  readonly asturias = input.required<Asturias>();
  readonly circunscripciones = input.required<Circunscripcion[]>();

  protected readonly filas = computed(() => resumenConcejos(this.circunscripciones()).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));

  protected readonly d = computed(() => {
    const a = this.asturias();
    const texto = (v: number | null) => (v === null ? '—' : formatoPorcentaje(v));
    const aut = progresoEscrutinio(a);
    const mun = progresoMunicipal(a);
    return {
      mesas: a.mesas,
      autonomico: { mesas: aut.mesas, pctMesas: aut.pctMesas },
      municipal: { mesas: mun.mesas, pctMesas: mun.pctMesas },
      horas: participaciones(a).map((h) => ({ hora: h.hora, pct: texto(h.datos.pct), mesas: h.datos.mesas })),
    };
  });

  protected num = formatoNumero;
  protected pct = (n: number) => formatoPorcentaje(n);
  protected color = colorCandidatura;
}
