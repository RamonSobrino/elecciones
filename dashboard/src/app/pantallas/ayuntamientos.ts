import { Component, computed, input, signal } from '@angular/core';
import { Candidatura, Circunscripcion, Comparativa } from '../modelo';
import { ComparativaTabla } from './comparativa';
import {
  CriterioResumen,
  Ficha,
  concejosPlanos,
  fichaConcejo,
  ordenarResumen,
  resumenConcejos,
} from '../nucleo/ayuntamientos';
import { resumenDiferencia } from '../nucleo/jornada';
import { formatoNumero, formatoPorcentaje, normalizar } from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

@Component({
  selector: 'app-ayuntamientos',
  imports: [ComparativaTabla],
  template: `
    <section class="tarjeta">
      <div class="herramientas">
        <input
          type="search"
          class="busqueda"
          placeholder="Buscar concejo por nombre"
          aria-label="Buscar concejo por nombre"
          [value]="busqueda()"
          (input)="busqueda.set($any($event.target).value)"
        />
        <label class="selector">
          Concejo
          <select aria-label="Concejo" [value]="elegido()" (change)="elegido.set($any($event.target).value)">
            <option value="">— elige un concejo —</option>
            @for (g of grupos(); track g.nombre) {
              <optgroup [label]="g.nombre">
                @for (c of g.concejos; track c.clave) {
                  <option [value]="c.clave" [selected]="c.clave === elegido()">{{ c.nombre }}</option>
                }
              </optgroup>
            }
          </select>
        </label>
      </div>
    </section>

    @if (ficha(); as f) {
      <section class="tarjeta ficha-concejo" id="ficha-concejo" aria-label="Ficha de {{ f.nombre }}">
        <header class="tarjeta-titulo">
          <h2>{{ f.nombre }} <span class="suave circ-nombre">{{ f.circunscripcion }}</span></h2>
          <span class="insignia">{{ f.concejales === null ? 'sin concejales' : f.concejales + ' concejales' }}</span>
        </header>

        <div class="datos-ficha">
          <div class="dato">
            <span class="dato-valor">{{ pct(f.pctMesas) }}</span>
            <span class="suave">escrutado municipal · {{ f.mesasEscrutadas }}/{{ f.mesas }} mesas</span>
          </div>
          <div class="dato">
            <span class="dato-valor">{{ pct(f.pctCenso) }}</span>
            <span class="suave">del censo escrutado</span>
          </div>
          @for (h of horasFicha(f); track h.hora) {
            <div class="dato">
              <span class="dato-valor">{{ h.datos.pct === null ? '—' : pct(h.datos.pct) }}</span>
              <span class="suave">participación {{ h.hora }} h · {{ h.datos.mesas }}/{{ h.datos.mesasTotal }} mesas</span>
            </div>
          }
        </div>

        @if (comparativaDe(f); as cmp) {
          <details class="autonomico" open>
            <summary>Participación frente a {{ cmp.eleccion }}@if (resumenDif(cmp); as r) { <span class="suave"> · {{ r }}</span> }</summary>
            <app-comparativa [comparativa]="cmp" />
          </details>
        }

        @if (f.reparto) {
          <div class="fichas" [attr.aria-label]="'Concejales de ' + f.nombre">
            @for (x of fichasDe(f); track x.siglas) {
              <span class="ficha" [style.background]="x.color" [title]="x.siglas + ': ' + x.concejales">
                {{ x.siglas }} {{ x.concejales }}
              </span>
            }
            @if (sinRepartir(f) > 0) {
              <span class="ficha vacia">{{ sinRepartir(f) }} sin repartir</span>
            }
          </div>
          <div class="barra-escanos" aria-hidden="true">
            @for (x of fichasDe(f); track x.siglas) {
              <span [style.flex-grow]="x.concejales" [style.background]="x.color"></span>
            }
            <span [style.flex-grow]="sinRepartir(f)" class="vacio"></span>
          </div>
        } @else {
          <p class="suave">Sin número de concejales para este concejo: no hay reparto.</p>
        }

        <div class="tabla-scroll"><table class="tabla compacta">
          <thead>
            <tr>
              <th>Candidatura</th><th class="num">Votos</th><th class="num">% válidos</th>
              <th class="num">Concejales</th>
            </tr>
          </thead>
          <tbody>
            @for (x of f.filas; track x.siglas) {
              <tr [class.apagada]="!x.supera">
                <td><span class="muestra" [style.background]="color(x.siglas)"></span>{{ x.siglas }}
                  @if (!x.supera) { <span class="etiqueta" title="No llega a la barrera">bajo {{ f.barrera }} %</span> }
                </td>
                <td class="num">{{ num(x.votos) }}</td>
                <td class="num">{{ pct(x.pct) }}</td>
                <td class="num">{{ f.reparto ? x.concejales : '—' }}</td>
              </tr>
            }
            <tr class="tenue"><td>Blancos</td><td class="num">{{ num(f.blancos) }}</td><td class="num">{{ pct(f.pctBlancos) }}</td><td></td></tr>
            <tr class="tenue"><td>Nulos</td><td class="num">{{ num(f.nulos) }}</td><td></td><td></td></tr>
          </tbody>
        </table></div>

        @if (f.reparto) {
          <p class="suave pie">
            Barrera {{ f.barrera }} % de los votos válidos: {{ num(f.reparto.votosBarrera) }} de {{ num(f.reparto.validos) }} votos
          </p>
          <p class="reparto">{{ ultimo(f) }}</p>
        }

        <details class="autonomico">
          <summary>Voto autonómico en este concejo</summary>
          <p class="suave pie">{{ f.autonomico.mesasEscrutadas }}/{{ f.mesas }} mesas con escrutinio autonómico ({{ pct(f.autonomico.pctMesas) }})</p>
          <div class="tabla-scroll"><table class="tabla compacta">
            <thead>
              <tr><th>Candidatura</th><th class="num">Votos</th><th class="num">% válidos</th></tr>
            </thead>
            <tbody>
              @for (x of f.autonomico.filas; track x.siglas) {
                <tr>
                  <td><span class="muestra" [style.background]="color(x.siglas)"></span>{{ x.siglas }}</td>
                  <td class="num">{{ num(x.votos) }}</td>
                  <td class="num">{{ pct(x.pct) }}</td>
                </tr>
              }
              <tr class="tenue"><td>Blancos</td><td class="num">{{ num(f.autonomico.blancos) }}</td><td class="num">{{ pct(f.autonomico.pctBlancos) }}</td></tr>
              <tr class="tenue"><td>Nulos</td><td class="num">{{ num(f.autonomico.nulos) }}</td><td></td></tr>
            </tbody>
          </table></div>
        </details>
      </section>
    }

    <section class="tarjeta resumen-concejos">
      <h2>Todos los concejos <span class="suave subtitulo">{{ filas().length }} de {{ total() }}</span></h2>
      <div class="tabla-scroll"><table class="tabla compacta tabla-concejos">
        <thead>
          <tr>
            <th [attr.aria-sort]="aria('nombre')"><button type="button" class="orden" (click)="ordenar('nombre')">Concejo{{ flecha('nombre') }}</button></th>
            <th [attr.aria-sort]="aria('escrutado')"><button type="button" class="orden" (click)="ordenar('escrutado')">% escrutado municipal{{ flecha('escrutado') }}</button></th>
            <th>Más votada</th>
            <th [attr.aria-sort]="aria('concejales')"><button type="button" class="orden" (click)="ordenar('concejales')">Concejales{{ flecha('concejales') }}</button></th>
          </tr>
        </thead>
        <tbody>
          @for (r of filas(); track r.clave) {
            <tr class="fila-concejo" [class.elegida]="r.clave === elegido()" tabindex="0" role="button"
                [attr.aria-label]="'Abrir la ficha de ' + r.nombre"
                (click)="abrir(r.clave)" (keydown.enter)="abrir(r.clave)">
              <td><span class="nombre-c">{{ r.nombre }}</span> <span class="suave circ-mini">{{ r.circunscripcion }}</span></td>
              <td class="pct-c">
                <span class="progreso-barra"><span [style.width.%]="r.pctEscrutado"></span></span>
                <span class="progreso-texto">{{ pct(r.pctEscrutado) }}</span>
              </td>
              <td class="lider-c">
                @if (r.lider; as l) {
                  <span class="muestra" [style.background]="color(l.siglas)"></span>{{ l.siglas }} {{ pct(l.pct) }}
                } @else { <span class="suave">sin votos</span> }
              </td>
              <td>
                <span class="fichas compactas">
                  @for (x of r.reparto; track x.siglas) {
                    <span class="ficha" [style.background]="color(x.siglas)" [title]="x.siglas + ': ' + x.concejales">{{ x.siglas }} {{ x.concejales }}</span>
                  } @empty {
                    <span class="suave">{{ r.concejales === null ? 'sin concejales' : '—' }}</span>
                  }
                </span>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="4" class="suave">Ningún concejo coincide con la búsqueda.</td></tr>
          }
        </tbody>
      </table></div>
    </section>
  `,
})
export class Ayuntamientos {
  readonly circunscripciones = input.required<Circunscripcion[]>();
  readonly candidaturas = input.required<Candidatura[]>();
  readonly barrera = input<number | undefined>(undefined);

  protected readonly busqueda = signal('');
  protected readonly elegido = signal('');
  protected readonly criterio = signal<CriterioResumen>('nombre');
  protected readonly ascendente = signal(true);

  protected readonly total = computed(() => concejosPlanos(this.circunscripciones()).length);

  protected readonly grupos = computed(() => {
    const q = normalizar(this.busqueda());
    return this.circunscripciones()
      .map((c) => ({
        nombre: c.nombre,
        concejos: c.concejos
          .filter((co) => !q || normalizar(co.nombre).includes(q) || `${c.nombre}|${co.nombre}` === this.elegido())
          .map((co) => ({ clave: `${c.nombre}|${co.nombre}`, nombre: co.nombre })),
      }))
      .filter((g) => g.concejos.length > 0);
  });

  private readonly resumen = computed(() => resumenConcejos(this.circunscripciones()));

  protected readonly filas = computed(() =>
    ordenarResumen(this.resumen(), this.criterio(), this.ascendente(), this.busqueda()),
  );

  protected readonly ficha = computed(() => {
    const clave = this.elegido();
    return clave ? fichaConcejo(this.circunscripciones(), this.candidaturas(), clave, this.barrera()) : null;
  });

  protected comparativaDe(f: Ficha): Comparativa | null {
    return concejosPlanos(this.circunscripciones()).find((x) => x.clave === f.clave)?.concejo.comparativa ?? null;
  }
  protected resumenDif = resumenDiferencia;

  protected pct(n: number): string { return formatoPorcentaje(n); }
  protected num(n: number): string { return formatoNumero(n); }
  protected color(siglas: string): string { return colorCandidatura(siglas); }

  protected fichasDe(f: Ficha) {
    return f.filas.filter((x) => x.concejales > 0).map((x) => ({ ...x, color: colorCandidatura(x.siglas) }));
  }

  protected horasFicha(f: Ficha) {
    return [
      { hora: 12, datos: f.p12 },
      { hora: 14, datos: f.p14 },
      { hora: 16, datos: f.p16 },
      { hora: 18, datos: f.p18 },
    ];
  }

  protected sinRepartir(f: Ficha): number {
    return Math.max(0, (f.concejales ?? 0) - f.filas.reduce((a, x) => a + x.concejales, 0));
  }

  protected ultimo(f: Ficha): string {
    const ult = f.reparto?.ultimoEscano;
    const sig = f.reparto?.siguiente;
    if (!ult) return 'Último concejal: pendiente de votos';
    let t = `Último concejal: ${ult.siglas}`;
    if (sig) t += ` · Siguiente: ${sig.siglas}, a ${formatoNumero(Math.ceil(sig.votosQueFaltan ?? 0))} votos`;
    return t;
  }

  protected ordenar(c: CriterioResumen): void {
    if (this.criterio() === c) {
      this.ascendente.update((a) => !a);
    } else {
      this.criterio.set(c);
      this.ascendente.set(c === 'nombre');
    }
  }

  protected flecha(c: CriterioResumen): string {
    return this.criterio() === c ? (this.ascendente() ? ' ▲' : ' ▼') : '';
  }

  protected aria(c: CriterioResumen): string {
    return this.criterio() !== c ? 'none' : this.ascendente() ? 'ascending' : 'descending';
  }

  protected abrir(clave: string): void {
    this.elegido.set(clave);
    document.getElementById('ficha-concejo')?.scrollIntoView?.({ block: 'start' });
  }
}
