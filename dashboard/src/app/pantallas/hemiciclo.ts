import { Component, computed, input } from '@angular/core';
import { Candidatura } from '../modelo';
import { formatoPorcentaje } from '../nucleo/calculos';
import { COLOR_SIN_ASIGNAR, colorCandidatura } from '../nucleo/colores';
import { asignarEscanos, posicionesEscanos } from '../nucleo/hemiciclo';

const TOTAL = 45;
const MAYORIA = 23;
const ESCALA = 100;
const DISPOSICION = posicionesEscanos(TOTAL, 5);

@Component({
  selector: 'app-hemiciclo',
  template: `
    <section class="tarjeta">
      <h2>Parlamento: {{ total }} escaños</h2>
      <svg class="hemiciclo" viewBox="-112 -126 224 142" role="img" [attr.aria-label]="descripcion()">
        @for (e of escanos(); track $index) {
          <circle [attr.cx]="e.x" [attr.cy]="e.y" [attr.r]="radio" [attr.fill]="e.color">
            <title>{{ e.siglas ?? 'Sin asignar' }}</title>
          </circle>
        }
        <line class="mayoria" x1="0" [attr.y1]="-ESCALA - 8" x2="0" y2="-34" />
        <text class="mayoria-texto" x="0" [attr.y]="-ESCALA - 10" text-anchor="middle">Mayoría absoluta: {{ mayoria }}</text>
        <text class="hemiciclo-total" x="0" y="-6" text-anchor="middle">{{ asignados() }}</text>
        <text class="hemiciclo-sub" x="0" y="8" text-anchor="middle">escaños repartidos</text>
      </svg>
      <ul class="leyenda">
        @for (l of leyenda(); track l.siglas) {
          <li>
            <span class="muestra" [style.background]="l.color"></span>
            <strong>{{ l.siglas }}</strong>
            <span>{{ l.escanos }} {{ l.escanos === 1 ? 'escaño' : 'escaños' }}</span>
            <span class="suave">{{ l.pct }}</span>
          </li>
        }
      </ul>
    </section>
  `,
})
export class Hemiciclo {
  readonly candidaturas = input.required<Candidatura[]>();
  readonly escanosPorSiglas = input.required<Record<string, number>>();
  /** Porcentaje sobre válidos de cada candidatura (siglas -> %). */
  readonly porcentajes = input<Record<string, number>>({});

  protected readonly total = TOTAL;
  protected readonly mayoria = MAYORIA;
  protected readonly ESCALA = ESCALA;
  protected readonly radio = DISPOSICION.radioEscano * ESCALA;

  private readonly orden = computed(() =>
    [...this.candidaturas()].sort((a, b) => a.orden - b.orden).map((c) => c.siglas),
  );

  protected readonly escanos = computed(() => {
    const asignacion = asignarEscanos(TOTAL, this.orden(), this.escanosPorSiglas());
    return DISPOSICION.escanos.map((e, i) => ({
      x: e.x * ESCALA,
      y: e.y * ESCALA,
      siglas: asignacion[i],
      color: asignacion[i] ? colorCandidatura(asignacion[i]!) : COLOR_SIN_ASIGNAR,
    }));
  });

  protected readonly asignados = computed(() => this.escanos().filter((e) => e.siglas).length);

  protected readonly leyenda = computed(() =>
    this.orden().map((s) => ({
      siglas: s,
      color: colorCandidatura(s),
      escanos: this.escanosPorSiglas()[s] ?? 0,
      pct: formatoPorcentaje(this.porcentajes()[s] ?? 0),
    })),
  );

  protected readonly descripcion = computed(
    () =>
      `Hemiciclo de ${TOTAL} escaños, mayoría absoluta ${MAYORIA}. ` +
      this.leyenda()
        .map((l) => `${l.siglas} ${l.escanos}`)
        .join(', '),
  );
}
