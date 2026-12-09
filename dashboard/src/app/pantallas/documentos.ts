import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { formatoHora } from '../nucleo/actas';
import {
  TAM_DOCUMENTOS,
  TIPOS_DOCUMENTO,
  autorDocumento,
  descripcionDocumento,
  textoTipoDocumento,
} from '../nucleo/documentos';
import { DocumentosServicio } from '../nucleo/documentos.servicio';
import { ImagenesServicio } from '../nucleo/imagenes.servicio';
import { UsuariosServicio } from '../nucleo/usuarios.servicio';
import { paginado } from '../nucleo/usuarios';
import { ZonasServicio } from '../nucleo/zonas.servicio';
import { VisorImagen } from './visor-imagen';

/** Pestaña Documentos: cuadrícula paginada de miniaturas de todo lo que suben interventores y apoderados. */
@Component({
  selector: 'app-documentos',
  imports: [VisorImagen],
  template: `
    <section class="tarjeta">
      <div class="herramientas">
        <label class="selector">
          <span>Zona</span>
          <select aria-label="Zona" [value]="filtros().zona" (change)="docs.filtrar({ zona: $any($event.target).value })">
            <option value="" [selected]="filtros().zona === ''">Todas</option>
            @for (z of zonas.zonas(); track z.id) {
              <option [value]="z.id" [selected]="filtros().zona === '' + z.id">{{ z.nombre }}</option>
            }
          </select>
        </label>
        <label class="selector">
          <span>Concejo</span>
          <select aria-label="Concejo" [value]="filtros().concejo" (change)="docs.filtrar({ concejo: $any($event.target).value })">
            <option value="" [selected]="filtros().concejo === ''">Todos</option>
            @for (c of usuarios.concejos(); track c.ine) {
              <option [value]="c.ine" [selected]="filtros().concejo === c.ine">{{ c.nombre }}</option>
            }
          </select>
        </label>
        <label class="selector">
          <span>Tipo</span>
          <select aria-label="Tipo de documento" [value]="filtros().tipo" (change)="docs.filtrar({ tipo: $any($event.target).value })">
            <option value="" [selected]="filtros().tipo === ''">Todos</option>
            @for (t of tipos; track t.valor) {
              <option [value]="t.valor" [selected]="filtros().tipo === t.valor">{{ t.texto }}</option>
            }
          </select>
        </label>
        <label class="selector">
          <span>Mesa</span>
          <input type="search" aria-label="Código de mesa" placeholder="33-…" autocomplete="off" [value]="filtros().mesa" (input)="escribir('mesa', $any($event.target).value)" />
        </label>
        <label class="selector">
          <span>Usuario</span>
          <input type="search" aria-label="Usuario" placeholder="usuario" autocomplete="off" autocapitalize="none" [value]="filtros().usuario" (input)="escribir('usuario', $any($event.target).value)" />
        </label>
        <button type="button" class="boton" (click)="docs.cargar()" [disabled]="docs.cargando()">{{ docs.cargando() ? 'Actualizando…' : 'Actualizar' }}</button>
      </div>

      @if (docs.error(); as e) { <p class="error" role="alert">{{ e }}</p> }

      <p class="suave" role="status" aria-live="polite">
        @if (docs.cargando() && !docs.elementos().length) { Cargando documentos… }
        @else if (!docs.total()) { No hay documentos con estos filtros. }
        @else { Mostrando {{ rango().desde }}–{{ rango().hasta }} de {{ docs.total() }} documentos. }
      </p>

      <ul class="cuadricula-docs" [class.cargando-tabla]="docs.cargando()">
        @for (d of docs.elementos(); track d.id; let i = $index) {
          <li>
            <button type="button" class="doc-miniatura" (click)="ver(i)" [attr.aria-label]="'Abrir ' + alt(d) + ', subido por ' + autor(d)">
              <span class="doc-imagen">
                @if (url(d.id); as u) {
                  <img [src]="u" [alt]="alt(d)" loading="lazy" />
                } @else if (fallida(d.id)) {
                  <span class="error">No se pudo cargar</span>
                } @else {
                  <span class="suave">Cargando…</span>
                }
              </span>
              <span class="doc-pie">
                <strong>{{ texto(d.tipo) }}</strong>
                <span class="codigo">{{ d.mesa }}</span>
                @if (d.descripcion) { <span>{{ d.descripcion }}</span> }
                <small class="suave">{{ d.concejo }}@if (d.zona) { · {{ d.zona }} }</small>
                <small class="suave">{{ autor(d) }} · {{ hora(d.recibidaEn) }}</small>
              </span>
            </button>
          </li>
        }
      </ul>

      @if (docs.total() > 0) {
        <nav class="paginador" aria-label="Paginación de documentos">
          <button type="button" class="boton" (click)="docs.irAPagina(docs.pagina() - 1)" [disabled]="docs.pagina() === 0 || docs.cargando()">← Anterior</button>
          <span class="suave">Página {{ docs.pagina() + 1 }} de {{ docs.totalPaginas() }}</span>
          <button type="button" class="boton" (click)="docs.irAPagina(docs.pagina() + 1)" [disabled]="docs.pagina() + 1 >= docs.totalPaginas() || docs.cargando()">Siguiente →</button>
        </nav>
      }
    </section>

    @if (visor() !== null) {
      <app-visor-imagen [documentos]="docs.elementos()" [inicio]="visor()!" (cerrar)="visor.set(null)" />
    }
  `,
})
export class Documentos implements OnInit, OnDestroy {
  protected readonly docs = inject(DocumentosServicio);
  protected readonly zonas = inject(ZonasServicio);
  protected readonly usuarios = inject(UsuariosServicio);
  private readonly imagenes = inject(ImagenesServicio);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly tipos = TIPOS_DOCUMENTO;
  protected readonly filtros = this.docs.filtros;
  protected readonly visor = signal<number | null>(null);
  protected readonly rango = computed(() => paginado(this.docs.total(), this.docs.pagina(), TAM_DOCUMENTOS));
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  protected autor = autorDocumento;
  protected alt = descripcionDocumento;
  protected texto = textoTipoDocumento;
  protected hora = formatoHora;

  ngOnInit(): void {
    void this.zonas.cargarSiHaceFalta();
    void this.usuarios.cargarConcejos();
    void this.docs.cargar();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
    this.imagenes.liberar();
  }

  /** Mesa y usuario esperan a que se deje de teclear. */
  protected escribir(campo: 'mesa' | 'usuario', valor: string): void {
    this.docs.filtros.update((f) => ({ ...f, [campo]: valor }));
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.docs.filtrar({}), 350);
  }

  protected ver(i: number): void {
    this.visor.set(i);
  }

  protected url(id: number): SafeUrl | null {
    const u = this.imagenes.urls()[id];
    return u ? this.sanitizer.bypassSecurityTrustUrl(u) : null;
  }

  protected fallida(id: number): boolean {
    return this.imagenes.fallidas().has(id);
  }
}

