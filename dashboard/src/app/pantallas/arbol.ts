import { Component, computed, input, signal } from '@angular/core';
import { Candidatura, Circunscripcion, ConcejoApi, Mesa, TipoPendiente } from '../modelo';
import {
  estaPendiente,
  formatoNumero,
  formatoPorcentaje,
  masVotada,
  normalizar,
  participacion,
  progresoEscrutinio,
} from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

interface FilaMesa {
  codigo: string;
  colegio: string;
  censo: string;
  p14: string | null;
  p18: string | null;
  escrutinio: string | null;
  votos: string[];
}

interface FilaConcejo {
  clave: string;
  nombre: string;
  pct: number;
  progreso: string;
  p14: string;
  p18: string;
  lider: string | null;
  colorLider: string;
  pendientes: number;
  abierto: boolean;
  mesas: FilaMesa[] | null;
}

@Component({
  selector: 'app-arbol',
  template: `
    <section class="tarjeta">
      <div class="herramientas">
        <input
          type="search"
          class="busqueda"
          placeholder="Buscar concejo o código de mesa"
          aria-label="Buscar concejo o código de mesa"
          [value]="busqueda()"
          (input)="busqueda.set($any($event.target).value)"
        />
        <label class="selector">
          Solo con pendientes de
          <select [value]="filtro()" (change)="filtro.set($any($event.target).value)">
            <option value="">— todos —</option>
            <option value="PARTICIPACION_14">Participación 14 h</option>
            <option value="PARTICIPACION_18">Participación 18 h</option>
            <option value="ESCRUTINIO">Escrutinio</option>
          </select>
        </label>
        <button class="boton" type="button" (click)="plegarTodo()">Plegar todo</button>
      </div>

      @for (c of arbol(); track c.nombre) {
        <div class="circunscripcion">
          <h2>
            {{ c.nombre }}
            <span class="suave">{{ c.resumen }}</span>
          </h2>
          @for (f of c.concejos; track f.clave) {
            <div class="concejo" [class.abierto]="f.abierto">
              <button
                type="button"
                class="concejo-fila"
                [attr.aria-expanded]="f.abierto"
                (click)="alternar(f.clave)"
              >
                <span class="flecha" aria-hidden="true">{{ f.abierto ? '▾' : '▸' }}</span>
                <span class="concejo-nombre">{{ f.nombre }}</span>
                <span class="progreso" [attr.title]="f.progreso + ' mesas escrutadas'">
                  <span class="progreso-barra"><span [style.width.%]="f.pct"></span></span>
                  <span class="progreso-texto">{{ f.progreso }}</span>
                </span>
                <span class="concejo-part suave">14 h {{ f.p14 }} · 18 h {{ f.p18 }}</span>
                <span class="concejo-lider">
                  @if (f.lider) {
                    <span class="muestra" [style.background]="f.colorLider"></span>{{ f.lider }}
                  } @else {
                    <span class="suave">sin votos</span>
                  }
                </span>
                @if (f.pendientes > 0 && filtro()) {
                  <span class="etiqueta">{{ f.pendientes }} pendientes</span>
                }
              </button>
              @if (f.mesas; as mesas) {
                <div class="tabla-scroll">
                  <table class="tabla compacta">
                    <thead>
                      <tr>
                        <th>Mesa</th><th>Colegio</th><th class="num">Censo</th>
                        <th>14 h</th><th>18 h</th><th>Escrutinio</th>
                        @for (k of candidaturasOrdenadas(); track k.siglas) {
                          <th class="num"><span class="muestra" [style.background]="k.color"></span>{{ k.siglas }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of mesas; track m.codigo) {
                        <tr>
                          <td class="codigo">{{ m.codigo }}</td>
                          <td>{{ m.colegio }}</td>
                          <td class="num">{{ m.censo }}</td>
                          <td><span class="chip" [class.si]="m.p14 !== null">{{ m.p14 ?? '—' }}</span></td>
                          <td><span class="chip" [class.si]="m.p18 !== null">{{ m.p18 ?? '—' }}</span></td>
                          <td><span class="chip" [class.si]="m.escrutinio !== null">{{ m.escrutinio ?? '—' }}</span></td>
                          @for (v of m.votos; track $index) {
                            <td class="num">{{ v }}</td>
                          }
                        </tr>
                      } @empty {
                        <tr><td [attr.colspan]="6 + candidaturas().length" class="suave">Sin mesas que coincidan.</td></tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          } @empty {
            <p class="suave vacio-texto">Ningún concejo coincide con la búsqueda.</p>
          }
        </div>
      }
    </section>
  `,
})
export class Arbol {
  readonly circunscripciones = input.required<Circunscripcion[]>();
  readonly candidaturas = input.required<Candidatura[]>();

  protected readonly busqueda = signal('');
  protected readonly filtro = signal<TipoPendiente | ''>('');
  private readonly abiertos = signal<ReadonlySet<string>>(new Set());

  protected readonly candidaturasOrdenadas = computed(() =>
    [...this.candidaturas()]
      .sort((a, b) => a.orden - b.orden)
      .map((c) => ({ siglas: c.siglas, color: colorCandidatura(c.siglas) })),
  );

  protected readonly arbol = computed(() => {
    const q = normalizar(this.busqueda());
    const tipo = this.filtro();
    const abiertos = this.abiertos();
    const siglas = this.candidaturasOrdenadas().map((c) => c.siglas);

    return this.circunscripciones().map((c) => {
      const concejos: FilaConcejo[] = [];
      for (const co of c.concejos) {
        const coincideNombre = !q || normalizar(co.nombre).includes(q);
        const mesasPendientes = tipo ? co.mesas.filter((m) => estaPendiente(m, tipo)) : co.mesas;
        if (tipo && mesasPendientes.length === 0) continue;
        let mesasCoinciden = mesasPendientes;
        if (!coincideNombre) {
          mesasCoinciden = mesasPendientes.filter((m) => normalizar(m.codigo).includes(q));
          if (mesasCoinciden.length === 0) continue;
        }
        const clave = `${c.nombre}|${co.nombre}`;
        const abierto = abiertos.has(clave);
        concejos.push(this.filaConcejo(co, clave, abierto, mesasPendientes.length, abierto ? mesasCoinciden : null, siglas));
      }
      const p = progresoEscrutinio(c);
      return {
        nombre: c.nombre,
        resumen: `${formatoNumero(p.mesas)} de ${formatoNumero(p.mesasTotal)} mesas escrutadas (${formatoPorcentaje(p.pctMesas)})`,
        concejos,
      };
    });
  });

  protected alternar(clave: string): void {
    this.abiertos.update((s) => {
      const nuevo = new Set(s);
      if (!nuevo.delete(clave)) nuevo.add(clave);
      return nuevo;
    });
  }

  protected plegarTodo(): void {
    this.abiertos.set(new Set());
  }

  private filaConcejo(
    co: ConcejoApi,
    clave: string,
    abierto: boolean,
    pendientes: number,
    mesas: Mesa[] | null,
    siglas: string[],
  ): FilaConcejo {
    const total = co.mesas.length;
    const escrutadas = co.mesas.filter((m) => m.escrutinio).length;
    // En el concejo `mesas` es la lista: el número de mesas es su longitud.
    const bloque = { ...co, mesas: total };
    const prog = progresoEscrutinio({ ...bloque, mesasEscrutadas: co.mesasEscrutadas ?? escrutadas });
    const texto = (v: number | null) => (v === null ? '—' : formatoPorcentaje(v));
    const lider = masVotada(bloque);
    return {
      clave,
      nombre: co.nombre,
      pct: prog.pctMesas,
      progreso: `${prog.mesas}/${total}`,
      p14: texto(participacion(bloque, 14).pct),
      p18: texto(participacion(bloque, 18).pct),
      lider: lider ? `${lider.siglas} ${formatoPorcentaje(lider.pct)}` : null,
      colorLider: lider ? colorCandidatura(lider.siglas) : 'transparent',
      pendientes,
      abierto,
      mesas: mesas ? mesas.map((m) => this.filaMesa(m, siglas)) : null,
    };
  }

  private filaMesa(m: Mesa, siglas: string[]): FilaMesa {
    const votos = m.escrutinio?.votos ?? {};
    return {
      codigo: m.codigo,
      colegio: m.colegio,
      censo: formatoNumero(m.censo),
      p14: m.p14 == null ? null : formatoNumero(m.p14),
      p18: m.p18 == null ? null : formatoNumero(m.p18),
      escrutinio: m.escrutinio ? formatoNumero(m.escrutinio.votantes) : null,
      votos: siglas.map((s) => (m.escrutinio ? formatoNumero(votos[s] ?? 0) : '')),
    };
  }
}
