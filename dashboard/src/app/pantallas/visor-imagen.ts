import { Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { Documento, autorDocumento, descripcionDocumento } from '../nucleo/documentos';
import { formatoHora, formatoTamano } from '../nucleo/actas';
import { ImagenesServicio } from '../nucleo/imagenes.servicio';

/** Visor (diálogo) de una imagen de documento, con anterior/siguiente y Escape para cerrar. */
@Component({
  selector: 'app-visor-imagen',
  host: { '(document:keydown)': 'tecla($event)' },
  template: `
    @if (actual(); as d) {
      <div class="telon" (click)="cerrar.emit()" aria-hidden="true"></div>
      <div class="dialogo dialogo-visor" role="dialog" aria-modal="true" aria-labelledby="visor-titulo">
        <header class="dialogo-cabecera">
          <div>
            <h2 id="visor-titulo">{{ titulo(d) }}</h2>
            <p class="suave dialogo-sub">
              {{ autor(d) }} · {{ hora(d.recibidaEn) }} · {{ tamano(d.bytes) }}
              @if (d.concejo) { · {{ d.concejo }} }
              ({{ indice() + 1 }} de {{ documentos().length }})
            </p>
          </div>
          <button type="button" class="boton cerrar" aria-label="Cerrar" (click)="cerrar.emit()" #cerrarBtn>✕</button>
        </header>
        <div class="dialogo-cuerpo visor-cuerpo">
          @if (url(d.id); as u) {
            <img class="visor-imagen" [src]="u" [alt]="alt(d)" />
          } @else if (fallida(d.id)) {
            <p class="error" role="alert">No se pudo cargar la imagen.</p>
            <button type="button" class="boton" (click)="imagenes.reintentar(d.id)">Reintentar</button>
          } @else {
            <p class="suave" role="status">Cargando imagen…</p>
          }
          <div class="acciones">
            <button type="button" class="boton" (click)="mover(-1)" [disabled]="indice() === 0">← Anterior</button>
            <button type="button" class="boton" (click)="mover(1)" [disabled]="indice() >= documentos().length - 1">Siguiente →</button>
          </div>
        </div>
      </div>
    }
  `,
})
export class VisorImagen implements OnInit, OnDestroy {
  readonly documentos = input.required<Documento[]>();
  /** Posición inicial. */
  readonly inicio = input(0);
  readonly cerrar = output<void>();

  protected readonly imagenes = inject(ImagenesServicio);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly indice = signal(0);
  protected readonly actual = computed(() => this.documentos()[this.indice()] ?? null);
  private abridor: HTMLElement | null = null;

  protected autor = autorDocumento;
  protected hora = formatoHora;
  protected tamano = formatoTamano;
  protected alt = descripcionDocumento;

  ngOnInit(): void {
    this.indice.set(Math.min(Math.max(0, this.inicio()), Math.max(0, this.documentos().length - 1)));
    this.abridor = document.activeElement as HTMLElement | null;
    document.body.classList.add('con-dialogo');
    for (const d of this.documentos()) this.imagenes.pedir(d.id);
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.cerrar')?.focus());
  }

  ngOnDestroy(): void {
    document.body.classList.remove('con-dialogo');
    if (this.abridor?.isConnected) this.abridor.focus();
  }

  protected titulo(d: Documento): string {
    return `${descripcionDocumento(d)}`;
  }

  protected url(id: number): SafeUrl | null {
    const u = this.imagenes.urls()[id];
    return u ? this.sanitizer.bypassSecurityTrustUrl(u) : null;
  }

  protected fallida(id: number): boolean {
    return this.imagenes.fallidas().has(id);
  }

  protected mover(delta: number): void {
    this.indice.update((i) => Math.min(Math.max(0, i + delta), this.documentos().length - 1));
  }

  protected tecla(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') this.cerrar.emit();
    else if (ev.key === 'ArrowLeft') this.mover(-1);
    else if (ev.key === 'ArrowRight') this.mover(1);
    else if (ev.key === 'Tab') {
      const foco = [...this.el.nativeElement.querySelectorAll<HTMLElement>('button:not([disabled])')];
      if (!foco.length) return;
      const activo = document.activeElement;
      if (ev.shiftKey && activo === foco[0]) { ev.preventDefault(); foco[foco.length - 1].focus(); }
      else if (!ev.shiftKey && activo === foco[foco.length - 1]) { ev.preventDefault(); foco[0].focus(); }
    }
  }
}
