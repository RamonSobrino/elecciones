import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { Candidatura, HORAS, HoraParticipacion, Circunscripcion, ConcejoApi, Mesa, TipoDato } from '../modelo';
import {
  estaPendiente,
  formatoNumero,
  formatoPorcentaje,
  masVotada,
  normalizar,
  participacionMesa,
  participaciones,
  progresoEscrutinio,
  ultimaParticipacion,
} from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';
import { fijadoPorCoordinacion } from '../nucleo/edicion';
import { EdicionServicio } from '../nucleo/edicion.servicio';
import { ActasServicio } from '../nucleo/actas.servicio';
import { ICONO_CONSTITUCION, ICONO_COBERTURA, TEXTO_CONSTITUCION, TEXTO_COBERTURA, estadoCobertura, estadoConstitucion } from '../nucleo/jornada';
import { numActas, textoIndicador, totalActas } from '../nucleo/actas';

/** ¿La mesa coincide con el texto buscado (ya normalizado)? Por código, local o localidad. */
function coincideMesa(m: Mesa, q: string): boolean {
  return [m.codigo, m.colegio, m.localidad].some((t) => !!t && normalizar(t).includes(q));
}

interface FilaMesa {
  codigo: string;
  colegio: string;
  localidad: string;
  censo: string;
  horas: (string | null)[];
  fijados: boolean[];
  fijadoEsc: boolean;
  fijadoMun: boolean;
  actasEsc: number;
  actasMun: number;
  actasTotal: number;
  actasTituloEsc: string;
  actasTituloMun: string;
  concejo: string;
  constClase: string;
  constIcono: string;
  constTexto: string;
  cobClase: string | null;
  cobIcono: string;
  cobTexto: string;
  incidencias: number;
  escrutinio: string | null;
  municipal: string | null;
  votos: string[];
}

interface FilaConcejo {
  clave: string;
  nombre: string;
  pct: number;
  progreso: string;
  participacion: string;
  participacionTitulo: string;
  lider: string | null;
  colorLider: string;
  pendientes: number;
  abierto: boolean;
  mesas: FilaMesa[] | null;
}

@Component({
  selector: 'app-arbol',
  imports: [NgTemplateOutlet],
  template: `
    <section class="tarjeta">
      <div class="herramientas">
        <input
          type="search"
          class="busqueda"
          placeholder="Buscar concejo, mesa, local o localidad"
          aria-label="Buscar concejo, mesa, local o localidad"
          [value]="busqueda()"
          (input)="busqueda.set($any($event.target).value)"
        />
        <label class="selector">
          Solo con pendientes de
          <select [value]="filtro()" (change)="filtro.set($any($event.target).value)">
            <option value="">— todos —</option>
            <option value="PARTICIPACION_12">Participación 12 h</option>
            <option value="PARTICIPACION_14">Participación 14 h</option>
            <option value="PARTICIPACION_16">Participación 16 h</option>
            <option value="PARTICIPACION_18">Participación 18 h</option>
            <option value="ESCRUTINIO">Escrutinio autonómico</option>
            <option value="ESCRUTINIO_MUNICIPAL">Escrutinio municipal</option>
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
                <span class="concejo-part suave" [attr.title]="f.participacionTitulo">{{ f.participacion }}</span>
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
                        <th>Mesa</th><th>Local</th><th class="num">Censo</th>
                        @for (h of horas; track h) { <th>{{ h }} h</th> }
                        <th>Esc. autonómico</th><th>Esc. municipal</th>
                        @for (k of candidaturasOrdenadas(); track k.siglas) {
                          <th class="num"><span class="muestra" [style.background]="k.color"></span>{{ k.siglas }}</th>
                        }
                      </tr>
                    </thead>
                    <tbody>
                      @for (m of mesas; track m.codigo) {
                        <tr>
                          <td class="codigo">
                            {{ m.codigo }}
                            <span class="marcas-mesa">
                              <span [class]="'marca-const ' + m.constClase" role="img" [attr.title]="m.constTexto" [attr.aria-label]="m.constTexto">{{ m.constIcono }}</span>
                              @if (m.cobClase) {
                                <span [class]="'semaforo ' + m.cobClase" role="img" [attr.title]="m.cobTexto" [attr.aria-label]="m.cobTexto">{{ m.cobIcono }}</span>
                              }
                              @if (m.incidencias > 0) {
                                <span class="marca-incidencia" role="img" [attr.title]="m.incidencias + (m.incidencias === 1 ? ' incidencia abierta' : ' incidencias abiertas')" [attr.aria-label]="m.incidencias + (m.incidencias === 1 ? ' incidencia abierta' : ' incidencias abiertas')">⚠ {{ m.incidencias }}</span>
                              }
                            </span>
                            <button type="button" class="boton mini" (click)="editar(m.codigo)" [attr.aria-label]="'Editar datos de la mesa ' + m.codigo">Editar datos</button>
                            <button type="button" class="boton mini" (click)="verActas(m, $event)" [disabled]="m.actasTotal === 0" [attr.aria-label]="m.actasTotal ? 'Ver las ' + m.actasTotal + ' fotos de actas de la mesa ' + m.codigo : 'La mesa ' + m.codigo + ' no tiene fotos de actas'">Actas</button>
                          </td>
                          <td class="local">
                            {{ m.colegio }}
                            @if (m.localidad) { <small class="suave">{{ m.localidad }}</small> }
                          </td>
                          <td class="num">{{ m.censo }}</td>
                          @for (h of m.horas; track $index) {
                            <td>
                              <span class="chip" [class.si]="h !== null" [class.fijado]="m.fijados[$index]">
                                @if (m.fijados[$index]) { <ng-container *ngTemplateOutlet="candado" /> }{{ h ?? '—' }}
                              </span>
                            </td>
                          }
                          <td>
                            <span class="chip" [class.si]="m.escrutinio !== null" [class.fijado]="m.fijadoEsc">
                              @if (m.fijadoEsc) { <ng-container *ngTemplateOutlet="candado" /> }{{ m.escrutinio ?? '—' }}
                            </span>
                            @if (m.actasEsc > 0) {
                              <button type="button" class="indicador-acta" (click)="verActas(m, $event)" [attr.title]="m.actasTituloEsc" [attr.aria-label]="m.actasTituloEsc + '. Abrir'"><span aria-hidden="true">📷 {{ m.actasEsc }}</span></button>
                            }
                          </td>
                          <td>
                            <span class="chip" [class.si]="m.municipal !== null" [class.fijado]="m.fijadoMun">
                              @if (m.fijadoMun) { <ng-container *ngTemplateOutlet="candado" /> }{{ m.municipal ?? '—' }}
                            </span>
                            @if (m.actasMun > 0) {
                              <button type="button" class="indicador-acta" (click)="verActas(m, $event)" [attr.title]="m.actasTituloMun" [attr.aria-label]="m.actasTituloMun + '. Abrir'"><span aria-hidden="true">📷 {{ m.actasMun }}</span></button>
                            }
                          </td>
                          @for (v of m.votos; track $index) {
                            <td class="num">{{ v }}</td>
                          }
                        </tr>
                      } @empty {
                        <tr><td [attr.colspan]="5 + horas.length + candidaturas().length" class="suave">Sin mesas que coincidan.</td></tr>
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
      <p class="suave leyenda-candado">Junto al código: constitución (✔ constituida, ✖ no constituida, ○ sin dato), cobertura (✔ verde, ▲ ámbar, ✖ rojo) y ⚠ incidencias abiertas.</p>
      <p class="suave leyenda-candado"><span aria-hidden="true">🔒</span> = dato introducido por coordinación (el interventor ya no puede modificarlo).</p>
    </section>

    <ng-template #candado>
      <span class="candado" title="Introducido por coordinación: el interventor ya no puede modificarlo" role="img" aria-label="Introducido por coordinación">🔒<span class="candado-texto">coord.</span></span>
    </ng-template>
  `,
})
export class Arbol {
  readonly circunscripciones = input.required<Circunscripcion[]>();
  readonly candidaturas = input.required<Candidatura[]>();

  private readonly edicion = inject(EdicionServicio);
  private readonly actas = inject(ActasServicio);
  protected readonly horas = HORAS;
  protected readonly busqueda = signal('');
  protected readonly filtro = signal<TipoDato | ''>('');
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
          mesasCoinciden = mesasPendientes.filter((m) => coincideMesa(m, q));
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

  protected editar(codigo: string): void {
    this.edicion.abrir(codigo);
  }

  protected verActas(m: FilaMesa, ev: Event): void {
    this.actas.abrir({ codigo: m.codigo, concejo: m.concejo, colegio: m.colegio, localidad: m.localidad || null });
    ev.stopPropagation();
  }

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
    const ultima = ultimaParticipacion(bloque);
    const lider = masVotada(bloque);
    return {
      clave,
      nombre: co.nombre,
      pct: prog.pctMesas,
      progreso: `${prog.mesas}/${total}`,
      participacion: ultima ? `${ultima.hora} h ${texto(ultima.pct)}` : 'Sin participación',
      participacionTitulo: participaciones(bloque)
        .map((p) => `${p.hora} h: ${texto(p.datos.pct)}`)
        .join(' · '),
      lider: lider ? `${lider.siglas} ${formatoPorcentaje(lider.pct)}` : null,
      colorLider: lider ? colorCandidatura(lider.siglas) : 'transparent',
      pendientes,
      abierto,
      mesas: mesas ? mesas.map((m) => this.filaMesa(m, siglas, co.nombre)) : null,
    };
  }

  /** Constitución, semáforo de cobertura e incidencias abiertas de la mesa (tolerante a servidores antiguos). */
  private marcas(m: Mesa) {
    const c = estadoConstitucion(m);
    const cob = estadoCobertura(m.cobertura);
    return {
      constClase: c.toLowerCase().replace('_', '-'),
      constIcono: ICONO_CONSTITUCION[c],
      constTexto: TEXTO_CONSTITUCION[c],
      cobClase: cob ? cob.toLowerCase() : null,
      cobIcono: cob ? ICONO_COBERTURA[cob] : '',
      cobTexto: cob ? `${TEXTO_COBERTURA[cob]}${m.motivo ? ': ' + m.motivo : ''}` : '',
      incidencias: m.incidenciasAbiertas ?? 0,
    };
  }

  private filaMesa(m: Mesa, siglas: string[], concejo: string): FilaMesa {
    const votos = m.escrutinio?.votos ?? {};
    return {
      codigo: m.codigo,
      colegio: m.colegio,
      localidad: m.localidad ?? '',
      censo: formatoNumero(m.censo),
      horas: HORAS.map((h: HoraParticipacion) => {
        const v = participacionMesa(m, h);
        return v === null ? null : formatoNumero(v);
      }),
      fijados: HORAS.map((h) => fijadoPorCoordinacion(m, `PARTICIPACION_${h}`)),
      fijadoEsc: fijadoPorCoordinacion(m, 'ESCRUTINIO'),
      fijadoMun: fijadoPorCoordinacion(m, 'ESCRUTINIO_MUNICIPAL'),
      actasEsc: numActas(m.actas, 'ESCRUTINIO'),
      actasMun: numActas(m.actas, 'ESCRUTINIO_MUNICIPAL'),
      actasTotal: totalActas(m.actas),
      actasTituloEsc: textoIndicador(numActas(m.actas, 'ESCRUTINIO'), 'ESCRUTINIO'),
      actasTituloMun: textoIndicador(numActas(m.actas, 'ESCRUTINIO_MUNICIPAL'), 'ESCRUTINIO_MUNICIPAL'),
      concejo,
      ...this.marcas(m),
      escrutinio: m.escrutinio ? formatoNumero(m.escrutinio.votantes) : null,
      municipal: m.escrutinioMunicipal ? formatoNumero(m.escrutinioMunicipal.votantes) : null,
      votos: siglas.map((s) => (m.escrutinio ? formatoNumero(votos[s] ?? 0) : '')),
    };
  }
}
