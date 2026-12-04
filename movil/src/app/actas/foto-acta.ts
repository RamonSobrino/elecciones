import { Component, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { ApiServidor } from '../nucleo/api-servidor';
import { TipoEnvio } from '../dominio/modelos';
import { ColaFotos } from './cola-fotos';
import { FotoActa, LIMITE_FOTOS } from './modelos-actas';

const kb = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`);

/** Sección «Foto del acta» de las pantallas de escrutinio (también con el dato fijado por coordinación). */
@Component({
  selector: 'app-foto-acta',
  template: `
    <section class="tarjeta acta" aria-labelledby="acta-titulo">
      <h2 id="acta-titulo">Foto del acta</h2>
      <p class="suave" id="acta-contador" aria-live="polite">{{ contadas() }} de {{ limite }} fotos</p>
      <input #camara type="file" accept="image/*" capture="environment" hidden aria-label="Hacer foto del acta" (change)="elegida($event)" />
      <input #galeria type="file" accept="image/*" hidden aria-label="Elegir foto de la galería" (change)="elegida($event)" />
      <button class="boton" type="button" [disabled]="!puedeAnadir() || procesando()" (click)="camara.click()">Hacer foto del acta</button>
      <button class="boton secundario" type="button" [disabled]="!puedeAnadir() || procesando()" (click)="galeria.click()">Elegir de la galería</button>
      @if (procesando()) {
        <p class="suave" role="status">Preparando la foto…</p>
      }
      @if (aviso()) {
        <p class="error" role="alert">{{ aviso() }}</p>
      }
      @if (!puedeAnadir() && !procesando()) {
        <p class="suave">Se ha llegado al máximo de {{ limite }} fotos.</p>
      }
      @if (fotos().length > 0) {
        <ul class="miniaturas" aria-label="Fotos de esta mesa">
          @for (f of fotos(); track f.uuidCliente; let i = $index) {
            <li [class]="'miniatura foto-' + f.estado">
              @if (urls()[f.uuidCliente]; as url) {
                <img [src]="url" [alt]="'Foto ' + (i + 1) + ' del acta'" width="96" height="96" />
              }
              <div class="datos">
                @switch (f.estado) {
                  @case ('subida') { <span class="estado estado-enviado">Subida</span> }
                  @case ('pendiente') {
                    <span class="estado estado-pendiente">Pendiente de subir</span>
                    @if (f.ultimoError) { <span class="suave">{{ f.ultimoError }} Se reintentará.</span> }
                  }
                  @case ('error') {
                    <span class="estado estado-rechazado">Error</span>
                    @for (e of f.errores; track e) { <span class="error" role="alert">{{ e }}</span> }
                  }
                }
                <span class="suave">{{ tam(f.bytes) }}</span>
                @if (f.estado === 'error') {
                  <button class="mini" type="button" (click)="cola.reintentar(f.uuidCliente)">Reintentar</button>
                }
                @if (f.estado !== 'pendiente') {
                  <button class="mini" type="button" (click)="cola.quitar(f.uuidCliente)"
                          [attr.aria-label]="'Quitar del móvil la foto ' + (i + 1)">Quitar del móvil</button>
                }
              </div>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    .miniaturas { list-style: none; margin: 12px 0 0; padding: 0; display: grid; gap: 10px; }
    .miniatura { display: flex; gap: 12px; align-items: flex-start; background: #fff; border: 2px solid var(--borde); border-radius: 10px; padding: 8px; }
    .miniatura.foto-subida { border-color: var(--ok); }
    .miniatura.foto-pendiente { border-color: var(--aviso); }
    .miniatura.foto-error { border-color: var(--error); }
    .miniatura img { width: 96px; height: 96px; object-fit: cover; border-radius: 6px; flex: none; background: #ddd; }
    .datos { display: flex; flex-direction: column; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
    .mini { font: inherit; font-weight: 700; min-height: 44px; padding: 6px 12px; border: 2px solid var(--primario); border-radius: 8px; background: #fff; color: var(--primario); }
  `,
})
export class FotoActaComponente {
  protected readonly cola = inject(ColaFotos);
  private readonly api = inject(ApiServidor);

  readonly mesa = input.required<string>();
  readonly tipo = input.required<TipoEnvio>();
  /** Fotos de esta mesa y tipo que el servidor ya tiene (de /mis-mesas). */
  readonly enServidor = input(0);

  protected readonly limite = LIMITE_FOTOS;
  protected readonly procesando = signal(false);
  protected readonly aviso = signal('');
  protected readonly urls = signal<Record<string, string>>({});
  private readonly activas = new Map<string, string>();

  protected readonly tam = kb;
  protected fotos = (): FotoActa[] => this.cola.deMesa(this.mesa(), this.tipo());
  protected contadas = (): number => this.cola.contadas(this.mesa(), this.tipo(), this.enServidor());
  protected puedeAnadir = (): boolean => this.contadas() < LIMITE_FOTOS;

  constructor() {
    // Miniaturas con object URLs: se crean para las fotos nuevas y se liberan cuando la foto desaparece.
    effect(() => {
      const actuales = new Set(this.fotos().map((f) => f.uuidCliente));
      for (const f of this.fotos()) {
        if (!this.activas.has(f.uuidCliente) && typeof URL.createObjectURL === 'function') {
          this.activas.set(f.uuidCliente, URL.createObjectURL(f.blob));
        }
      }
      for (const [id, url] of this.activas) {
        if (!actuales.has(id)) {
          URL.revokeObjectURL(url);
          this.activas.delete(id);
        }
      }
      this.urls.set(Object.fromEntries(this.activas));
    });
    // Cuando una foto llega al servidor, se refresca /mis-mesas para actualizar el contador del servidor.
    let ultimas = this.cola.subidas();
    effect(() => {
      const n = this.cola.subidas();
      if (n !== ultimas) {
        ultimas = n;
        void this.api.refrescar();
      }
    });
    inject(DestroyRef).onDestroy(() => {
      for (const url of this.activas.values()) URL.revokeObjectURL(url);
      this.activas.clear();
    });
  }

  protected async elegida(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo) return;
    this.aviso.set('');
    this.procesando.set(true);
    try {
      await this.cola.anadir(archivo, this.mesa(), this.tipo(), this.enServidor());
    } catch (e) {
      this.aviso.set(e instanceof Error ? e.message : 'No se pudo guardar la foto.');
    } finally {
      this.procesando.set(false);
    }
  }
}
