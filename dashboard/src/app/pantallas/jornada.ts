import { Component, OnInit, computed, effect, inject, untracked } from '@angular/core';
import { formatoNumero, formatoPorcentaje } from '../nucleo/calculos';
import { CoberturaServicio } from '../nucleo/cobertura.servicio';
import { PanelServicio } from '../nucleo/panel.servicio';
import { Sesion } from '../nucleo/sesion';
import {
  ICONO_COBERTURA,
  TEXTO_COBERTURA,
  codigoMesaCobertura,
  claseDiferencia,
  filasJornada,
  flechaDiferencia,
  hayDatosJornada,
  resumenIncidencias,
  textoDiferencia,
  totalesCobertura,
  totalesConstitucion,
} from '../nucleo/jornada';
import { enlaceTelefono } from '../nucleo/usuarios';
import { ComparativaTabla } from './comparativa';

/** Pestaña Jornada: constitución de mesas, semáforo de cobertura y participación frente a 2023. */
@Component({
  selector: 'app-jornada',
  imports: [ComparativaTabla],
  template: `
    @if (panel.panel(); as p) {
      @if (!hay()) {
        <p class="aviso" role="status">El servidor no envía todavía datos de jornada (constitución, cobertura, incidencias). Actualiza el servidor para verlos.</p>
      }

      <section class="rejilla-tarjetas" aria-label="Resumen de la jornada">
        <article class="tarjeta" aria-labelledby="j-const">
          <h2 id="j-const">Constitución de mesas</h2>
          <div class="cifras">
            <div class="cifra ok"><strong>{{ num(constit().constituidas) }}</strong><span><span aria-hidden="true">✔</span> constituidas</span></div>
            <div class="cifra mal"><strong>{{ num(constit().noConstituidas) }}</strong><span><span aria-hidden="true">✖</span> no constituidas</span></div>
            <div class="cifra neutra"><strong>{{ num(constit().sinDato) }}</strong><span><span aria-hidden="true">○</span> sin dato</span></div>
          </div>
          <div class="barra-apilada" role="img" [attr.aria-label]="textoConstitucion()">
            <span class="b-ok" [style.flex-grow]="constit().constituidas"></span>
            <span class="b-mal" [style.flex-grow]="constit().noConstituidas"></span>
            <span class="b-nada" [style.flex-grow]="constit().sinDato"></span>
          </div>
          <p class="suave pie">{{ textoConstitucion() }}</p>
        </article>

        <article class="tarjeta" aria-labelledby="j-cob">
          <h2 id="j-cob">Cobertura de mesas</h2>
          <div class="cifras">
            <div class="cifra semaforo-verde"><strong>{{ num(cobertura().verde) }}</strong><span><span aria-hidden="true">{{ iconos.VERDE }}</span> {{ textos.VERDE }}</span></div>
            <div class="cifra semaforo-ambar"><strong>{{ num(cobertura().ambar) }}</strong><span><span aria-hidden="true">{{ iconos.AMBAR }}</span> {{ textos.AMBAR }}</span></div>
            <div class="cifra semaforo-rojo"><strong>{{ num(cobertura().rojo) }}</strong><span><span aria-hidden="true">{{ iconos.ROJO }}</span> {{ textos.ROJO }}</span></div>
          </div>
          <p class="suave pie">Rojo: sin interventor ni apoderado. Ámbar: solo apoderado, o interventor que aún no ha entrado en la app.</p>
        </article>

        <article class="tarjeta" aria-labelledby="j-inc">
          <h2 id="j-inc">Incidencias</h2>
          <div class="cifras">
            <div class="cifra mal"><strong>{{ num(incidencias().abiertas) }}</strong><span>abiertas</span></div>
            <div class="cifra neutra"><strong>{{ num(incidencias().enGestion) }}</strong><span>en gestión</span></div>
            <div class="cifra ok"><strong>{{ num(incidencias().resueltas) }}</strong><span>resueltas</span></div>
          </div>
          <p class="suave pie">Por gravedad: {{ num(incidencias().alta) }} altas · {{ num(incidencias().media) }} medias · {{ num(incidencias().baja) }} bajas.</p>
        </article>
      </section>

      <section class="tarjeta" aria-labelledby="j-part">
        <h2 id="j-part">Participación frente a {{ eleccion() }}</h2>
        <p class="suave pie">Cada hora compara solo las mesas que ya han informado con la participación de esos mismos concejos en la referencia. Para las 12 y las 16 h no hay referencia oficial. En el total de Asturias, las 14 y 18 h se comparan con el porcentaje global de 2023 (solo existe el avance de toda Asturias).</p>
        <app-comparativa [comparativa]="p.asturias.comparativa" />
      </section>

      <section class="tarjeta" aria-labelledby="j-lista">
        <div class="tarjeta-titulo">
          <h2 id="j-lista">Mesas a llamar</h2>
          <button type="button" class="boton" (click)="cobServicio.cargar()" [disabled]="cobServicio.cargando()">{{ cobServicio.cargando() ? 'Actualizando…' : 'Actualizar' }}</button>
        </div>
        @if (cobServicio.error(); as e) { <p class="error" role="alert">{{ e }}</p> }
        @if (cobServicio.mesas().length === 0 && !cobServicio.cargando() && !cobServicio.error()) {
          <p class="ok-texto">No hay mesas en rojo ni en ámbar.</p>
        }
        <ul class="lista-cobertura">
          @for (m of cobServicio.mesas(); track codigo(m)) {
            <li [class]="'cob-' + m.estado.toLowerCase()">
              <span [class]="'semaforo ' + m.estado.toLowerCase()" role="img" [attr.aria-label]="textos[m.estado]" [attr.title]="textos[m.estado]">{{ iconos[m.estado] }}</span>
              <div class="cob-mesa">
                <strong class="codigo">{{ codigo(m) }}</strong>
                <span>{{ m.colegio }}@if (m.localidad) { <small class="suave"> · {{ m.localidad }}</small> }</span>
                <small class="suave">{{ m.concejo }}@if (m.motivo) { · {{ m.motivo }} }</small>
              </div>
              <div class="cob-personas">
                @for (i of m.interventores ?? []; track $index) {
                  <span>{{ i.nombre }} <small class="suave">interventor</small>@if (tel(i.telefono); as t) { <a [href]="t">{{ i.telefono }}</a> }</span>
                }
                @for (a of m.apoderados ?? []; track $index) {
                  <span>{{ a.nombre }} <small class="suave">apoderado</small>@if (tel(a.telefono); as t) { <a [href]="t">{{ a.telefono }}</a> }</span>
                }
                @if (!(m.interventores?.length || m.apoderados?.length)) {
                  <span class="suave">Nadie asignado</span>
                }
              </div>
            </li>
          }
        </ul>
      </section>

      <section class="tarjeta" aria-labelledby="j-tabla">
        <h2 id="j-tabla">Jornada por {{ tabla().titulo.toLowerCase() }}</h2>
        <div class="tabla-scroll">
          <table class="tabla compacta">
            <thead>
              <tr>
                <th scope="col">{{ tabla().titulo }}</th>
                <th scope="col" class="num">Mesas</th>
                <th scope="col" class="num">Constituidas</th>
                <th scope="col" class="num">Sin constituir</th>
                <th scope="col" class="num">Sin dato</th>
                <th scope="col" class="num">Cobertura</th>
                <th scope="col" class="num">Incid. abiertas</th>
                <th scope="col" class="num">Participación vs {{ eleccion() }}</th>
              </tr>
            </thead>
            <tbody>
              @for (f of tabla().filas; track f.clave) {
                <tr>
                  <th scope="row">{{ f.nombre }}</th>
                  <td class="num">{{ num(f.mesas) }}</td>
                  <td class="num">{{ num(f.constitucion.constituidas) }}</td>
                  <td class="num">{{ num(f.constitucion.noConstituidas) }}</td>
                  <td class="num">{{ num(f.constitucion.sinDato) }}</td>
                  <td class="num celda-cob">
                    <span class="cob-mini verde" title="Cubiertas">✔ {{ f.cobertura.verde }}</span>
                    <span class="cob-mini ambar" title="Cobertura parcial">▲ {{ f.cobertura.ambar }}</span>
                    <span class="cob-mini rojo" title="Sin cobertura">✖ {{ f.cobertura.rojo }}</span>
                  </td>
                  <td class="num">{{ f.incidenciasAbiertas > 0 ? '⚠ ' + f.incidenciasAbiertas : '0' }}</td>
                  <td class="num">
                    @if (f.diferencia; as d) {
                      <span [class]="'dif ' + clase(d.diferencia)"><span aria-hidden="true">{{ flecha(d.diferencia) }}</span> {{ texto(d.diferencia) }}</span>
                      <small class="suave"> {{ d.texto }}</small>
                    } @else { <span class="suave">—</span> }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="8" class="suave">Sin datos.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </section>
    } @else {
      <p class="suave cargando">Cargando datos…</p>
    }
  `,
})
export class Jornada implements OnInit {
  protected readonly panel = inject(PanelServicio);
  private readonly sesion = inject(Sesion);
  protected readonly cobServicio = inject(CoberturaServicio);

  protected readonly iconos = ICONO_COBERTURA;
  protected readonly textos = TEXTO_COBERTURA;

  private ultimaVersion = -1;

  constructor() {
    // La lista de mesas a llamar se recarga cuando el panel cambia de versión (nuevos accesos, constituciones...).
    effect(() => {
      const v = this.panel.panel()?.version;
      untracked(() => {
        if (v === undefined || v === this.ultimaVersion) return;
        this.ultimaVersion = v;
        void this.cobServicio.cargar();
      });
    });
  }

  ngOnInit(): void {
    void this.cobServicio.cargar();
  }

  protected readonly hay = computed(() => { const p = this.panel.panel(); return !!p && hayDatosJornada(p); });
  protected readonly constit = computed(() => {
    const a = this.panel.panel()?.asturias;
    return totalesConstitucion(a?.constitucion, a?.mesas);
  });
  protected readonly cobertura = computed(() => totalesCobertura(this.panel.panel()?.asturias.cobertura));
  protected readonly incidencias = computed(() => resumenIncidencias(this.panel.panel()?.asturias.incidencias));
  protected readonly eleccion = computed(() => this.panel.panel()?.asturias.comparativa?.eleccion ?? 'Autonómicas 2023');
  protected readonly tabla = computed(() => {
    const p = this.panel.panel();
    return p ? filasJornada(p, this.sesion.esCentral()) : { titulo: 'Concejo' as const, filas: [] };
  });
  protected readonly textoConstitucion = computed(() => {
    const c = this.constit();
    const total = c.constituidas + c.noConstituidas + c.sinDato;
    return `${formatoPorcentaje(total ? (100 * c.constituidas) / total : 0)} de las mesas constituidas (${formatoNumero(c.constituidas)} de ${formatoNumero(total)})`;
  });

  protected num = formatoNumero;
  protected codigo = codigoMesaCobertura;
  protected tel = enlaceTelefono;
  protected clase = claseDiferencia;
  protected flecha = flechaDiferencia;
  protected texto = (d: number | null) => textoDiferencia(d) ?? '';
}
