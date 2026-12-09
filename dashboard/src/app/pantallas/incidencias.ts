import { Component, OnDestroy, OnInit, effect, inject, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { formatoHora } from '../nucleo/actas';
import { Documento } from '../nucleo/documentos';
import { mensajeDeError } from '../nucleo/edicion.servicio';
import { ImagenesServicio } from '../nucleo/imagenes.servicio';
import {
  ESTADOS_INCIDENCIA,
  GRAVEDADES,
  Incidencia,
  MAX_NOTA,
  estadosDestino,
  iconoEstadoIncidencia,
  iconoGravedad,
  numFotos,
  textoCategoria,
  textoEstadoIncidencia,
  textoGravedad,
  ultimaNota,
} from '../nucleo/incidencias';
import { IncidenciasServicio } from '../nucleo/incidencias.servicio';
import { PanelServicio } from '../nucleo/panel.servicio';
import { enlaceTelefono } from '../nucleo/usuarios';
import { UsuariosServicio } from '../nucleo/usuarios.servicio';
import { ZonasServicio } from '../nucleo/zonas.servicio';
import { VisorImagen } from './visor-imagen';

/** Pestaña Incidencias: lista en directo con filtros, cambio de estado con nota, historial y fotos. */
@Component({
  selector: 'app-incidencias',
  imports: [VisorImagen],
  template: `
    @if (servicio.hayAltas()) {
      <p class="aviso-alta" role="alert">
        <span aria-hidden="true">▲▲▲</span>
        <strong>{{ servicio.altasAbiertas() }} {{ servicio.altasAbiertas() === 1 ? 'incidencia abierta de gravedad alta' : 'incidencias abiertas de gravedad alta' }}</strong>
        sin gestionar.
        <button type="button" class="boton mini" (click)="verAltas()">Ver solo esas</button>
      </p>
    }

    <section class="tarjeta">
      <div class="herramientas">
        <label class="selector">
          <span>Estado</span>
          <select aria-label="Estado" [value]="filtros().estado" (change)="servicio.filtrar({ estado: $any($event.target).value })">
            <option value="" [selected]="filtros().estado === ''">Todos</option>
            @for (e of estados; track e.valor) { <option [value]="e.valor" [selected]="filtros().estado === e.valor">{{ e.texto }}</option> }
          </select>
        </label>
        <label class="selector">
          <span>Gravedad</span>
          <select aria-label="Gravedad" [value]="filtros().gravedad" (change)="servicio.filtrar({ gravedad: $any($event.target).value })">
            <option value="" [selected]="filtros().gravedad === ''">Todas</option>
            @for (g of gravedades; track g.valor) { <option [value]="g.valor" [selected]="filtros().gravedad === g.valor">{{ g.texto }}</option> }
          </select>
        </label>
        <label class="selector">
          <span>Zona</span>
          <select aria-label="Zona" [value]="filtros().zona" (change)="servicio.filtrar({ zona: $any($event.target).value })">
            <option value="" [selected]="filtros().zona === ''">Todas</option>
            @for (z of zonas.zonas(); track z.id) { <option [value]="z.id" [selected]="filtros().zona === '' + z.id">{{ z.nombre }}</option> }
          </select>
        </label>
        <label class="selector">
          <span>Concejo</span>
          <select aria-label="Concejo" [value]="filtros().concejo" (change)="servicio.filtrar({ concejo: $any($event.target).value })">
            <option value="" [selected]="filtros().concejo === ''">Todos</option>
            @for (c of usuarios.concejos(); track c.ine) { <option [value]="c.ine" [selected]="filtros().concejo === c.ine">{{ c.nombre }}</option> }
          </select>
        </label>
        <button type="button" class="boton" (click)="limpiar()">Quitar filtros</button>
      </div>

      @if (servicio.error(); as e) { <p class="error" role="alert">{{ e }}</p> }
      <p class="suave" role="status" aria-live="polite">
        @if (servicio.cargando() && !servicio.lista().length) { Cargando incidencias… }
        @else if (!servicio.lista().length) { No hay incidencias con estos filtros. }
        @else { {{ servicio.lista().length }} {{ servicio.lista().length === 1 ? 'incidencia' : 'incidencias' }}, en directo. }
      </p>

      <ul class="lista-incidencias">
        @for (i of servicio.lista(); track i.id) {
          <li [class]="'incidencia grav-' + i.gravedad.toLowerCase() + ' est-' + i.estado.toLowerCase()">
            <div class="inc-cabecera">
              <span [class]="'etiqueta-grav ' + i.gravedad.toLowerCase()"><span aria-hidden="true">{{ iconoG(i.gravedad) }}</span> {{ textoG(i.gravedad) }}</span>
              <span [class]="'etiqueta-estado ' + i.estado.toLowerCase()"><span aria-hidden="true">{{ iconoE(i.estado) }}</span> {{ textoE(i.estado) }}</span>
              <strong>{{ categoria(i.categoria) }}</strong>
              <span class="codigo">{{ i.mesa }}</span>
              <span class="suave">{{ i.concejo }}@if (i.zona) { · {{ i.zona }} }</span>
              <span class="suave inc-hora">{{ hora(i.recibidaEn) }}</span>
            </div>
            <p class="inc-descripcion">{{ i.descripcion }}</p>
            <div class="inc-pie">
              <span>{{ i.nombre || i.usuario }}@if (tel(i.telefono); as t) { <a [href]="t">{{ i.telefono }}</a> }</span>
              @if (fotos(i) > 0) { <span class="suave"><span aria-hidden="true">📷</span> {{ fotos(i) }} {{ fotos(i) === 1 ? 'foto' : 'fotos' }}</span> }
              @if (nota(i); as n) { <span class="suave">Última nota: {{ n }}</span> }
              <button type="button" class="boton mini" [attr.aria-expanded]="abierta() === i.id" (click)="alternar(i)">
                {{ abierta() === i.id ? 'Cerrar' : 'Gestionar' }}
              </button>
            </div>

            @if (abierta() === i.id) {
              <div class="inc-detalle">
                <form (submit)="$event.preventDefault(); guardar(i)" class="inc-form" novalidate>
                  <label class="campo">
                    <span>Nuevo estado</span>
                    <select name="estado" [value]="estadoNuevo()" (change)="estadoNuevo.set($any($event.target).value)">
                      @for (e of destinos(i); track e.valor) { <option [value]="e.valor" [selected]="estadoNuevo() === e.valor">{{ e.texto }}</option> }
                    </select>
                  </label>
                  <label class="campo">
                    <span>Nota para el interventor <small class="suave">(opcional, {{ notaTexto().length }}/{{ maxNota }})</small></span>
                    <textarea name="nota" rows="2" [attr.maxlength]="maxNota" [value]="notaTexto()" (input)="notaTexto.set($any($event.target).value)"></textarea>
                  </label>
                  @if (errorCambio(); as e) { <p class="error" role="alert">{{ e }}</p> }
                  <div class="acciones">
                    <button type="submit" class="boton primario" [disabled]="ocupado()">{{ ocupado() ? 'Guardando…' : 'Guardar cambio' }}</button>
                  </div>
                </form>

                <h3 class="subtitulo">Historial</h3>
                <ol class="historial">
                  @for (h of i.historial ?? []; track $index) {
                    <li>
                      <span [class]="'etiqueta-estado ' + h.estado.toLowerCase()"><span aria-hidden="true">{{ iconoE(h.estado) }}</span> {{ textoE(h.estado) }}</span>
                      <span class="suave">{{ hora(h.en) }}@if (h.nombre || h.usuario) { · {{ h.nombre || h.usuario }} }</span>
                      @if (h.nota) { <span class="hist-nota">{{ h.nota }}</span> }
                    </li>
                  } @empty {
                    <li class="suave">Sin historial.</li>
                  }
                </ol>

                @if (fotos(i) > 0) {
                  <h3 class="subtitulo">Fotos adjuntas</h3>
                  @if (errorFotos(); as e) { <p class="error" role="alert">{{ e }}</p> }
                  <ul class="fotos-incidencia">
                    @for (d of fotosAbiertas(); track d.id; let k = $index) {
                      <li>
                        <button type="button" class="doc-miniatura chica" (click)="visor.set(k)" [attr.aria-label]="'Ver foto ' + (k + 1) + ' de la incidencia de la mesa ' + i.mesa">
                          <span class="doc-imagen">
                            @if (url(d.id); as u) { <img [src]="u" [alt]="'Foto ' + (k + 1) + ' de la incidencia de la mesa ' + i.mesa" /> }
                            @else if (fallida(d.id)) { <span class="error">Error</span> }
                            @else { <span class="suave">Cargando…</span> }
                          </span>
                        </button>
                      </li>
                    } @empty {
                      @if (!errorFotos()) { <li class="suave">Cargando fotos…</li> }
                    }
                  </ul>
                }
              </div>
            }
          </li>
        }
      </ul>
    </section>

    @if (visor() !== null) {
      <app-visor-imagen [documentos]="fotosAbiertas()" [inicio]="visor()!" (cerrar)="visor.set(null)" />
    }
  `,
})
export class Incidencias implements OnInit, OnDestroy {
  protected readonly servicio = inject(IncidenciasServicio);
  protected readonly zonas = inject(ZonasServicio);
  protected readonly usuarios = inject(UsuariosServicio);
  private readonly panel = inject(PanelServicio);
  private readonly imagenes = inject(ImagenesServicio);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly filtros = this.servicio.filtros;
  protected readonly estados = ESTADOS_INCIDENCIA;
  protected readonly gravedades = GRAVEDADES;
  protected readonly maxNota = MAX_NOTA;

  protected readonly abierta = signal<number | null>(null);
  protected readonly estadoNuevo = signal('EN_GESTION');
  protected readonly notaTexto = signal('');
  protected readonly ocupado = signal(false);
  protected readonly errorCambio = signal<string | null>(null);
  protected readonly fotosAbiertas = signal<Documento[]>([]);
  protected readonly errorFotos = signal<string | null>(null);
  protected readonly visor = signal<number | null>(null);

  private ultimaVersion = -1;

  protected hora = (iso: string | null | undefined) => (iso ? formatoHora(iso) : '');
  protected categoria = textoCategoria;
  protected iconoG = iconoGravedad;
  protected textoG = textoGravedad;
  protected iconoE = iconoEstadoIncidencia;
  protected textoE = textoEstadoIncidencia;
  protected destinos = (i: Incidencia) => estadosDestino(i.estado);
  protected fotos = numFotos;
  protected nota = ultimaNota;
  protected tel = enlaceTelefono;

  constructor() {
    // En directo: cualquier cambio del panel (nueva incidencia, cambio de estado...) recarga la lista.
    effect(() => {
      const v = this.panel.panel()?.version;
      untracked(() => {
        if (v === undefined || v === this.ultimaVersion) return;
        this.ultimaVersion = v;
        void this.servicio.cargar();
      });
    });
  }

  ngOnInit(): void {
    void this.zonas.cargarSiHaceFalta();
    void this.usuarios.cargarConcejos();
    void this.servicio.cargar();
  }

  ngOnDestroy(): void {
    this.imagenes.liberar();
  }

  protected limpiar(): void {
    this.servicio.filtrar({ estado: '', gravedad: '', zona: '', concejo: '', mesa: '' });
  }

  protected verAltas(): void {
    this.servicio.filtrar({ estado: 'ABIERTA', gravedad: 'ALTA' });
  }

  protected alternar(i: Incidencia): void {
    this.visor.set(null);
    this.imagenes.liberar();
    this.fotosAbiertas.set([]);
    this.errorFotos.set(null);
    this.errorCambio.set(null);
    if (this.abierta() === i.id) {
      this.abierta.set(null);
      return;
    }
    this.abierta.set(i.id);
    // Por defecto, el paso natural: Abierta -> En gestión -> Resuelta (reabrir es una opción, no lo sugerido).
    this.estadoNuevo.set(i.estado === 'EN_GESTION' ? 'RESUELTA' : (this.destinos(i)[0]?.valor ?? 'ABIERTA'));
    this.notaTexto.set('');
    if (numFotos(i) > 0) void this.cargarFotos(i);
  }

  private async cargarFotos(i: Incidencia): Promise<void> {
    try {
      const docs = await this.servicio.fotos(i);
      if (this.abierta() !== i.id) return;
      this.fotosAbiertas.set(docs);
      for (const d of docs) this.imagenes.pedir(d.id);
    } catch (e) {
      if (this.abierta() === i.id) this.errorFotos.set(mensajeDeError(e).replace('guardar', 'cargar'));
    }
  }

  protected async guardar(i: Incidencia): Promise<void> {
    if (this.ocupado()) return;
    this.ocupado.set(true);
    this.errorCambio.set(null);
    const error = await this.servicio.cambiarEstado(i.id, this.estadoNuevo(), this.notaTexto());
    this.ocupado.set(false);
    if (error) {
      this.errorCambio.set(error);
      return;
    }
    this.abierta.set(null);
    this.imagenes.liberar();
  }

  protected url(id: number): SafeUrl | null {
    const u = this.imagenes.urls()[id];
    return u ? this.sanitizer.bypassSecurityTrustUrl(u) : null;
  }

  protected fallida(id: number): boolean {
    return this.imagenes.fallidas().has(id);
  }
}
