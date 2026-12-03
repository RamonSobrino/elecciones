import { Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import {
  Acta,
  agruparActas,
  formatoHora,
  formatoTamano,
  limitarZoom,
  nombreFichero,
  ordenPlano,
  quienSubio,
} from '../nucleo/actas';
import { ActasServicio } from '../nucleo/actas.servicio';

const FOCUSABLES = 'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/** Visor (diálogo) con las fotos de las actas de una mesa. */
@Component({
  selector: 'app-actas',
  host: { '(document:keydown)': 'tecla($event)' },
  template: `
    @if (solicitud(); as s) {
      <div class="telon" (click)="cerrar()" aria-hidden="true"></div>
      <div class="dialogo dialogo-actas" role="dialog" aria-modal="true" aria-labelledby="actas-titulo" #caja>
        <header class="dialogo-cabecera">
          <div>
            <h2 id="actas-titulo">Actas de la mesa {{ s.codigo }}</h2>
            <p class="suave dialogo-sub">
              {{ s.concejo }} · {{ s.colegio }}@if (s.localidad) { ({{ s.localidad }}) }
            </p>
          </div>
          <button type="button" class="boton cerrar" aria-label="Cerrar" (click)="cerrar()" #cerrarBtn>✕</button>
        </header>
        <div class="dialogo-cuerpo" aria-live="polite">
          @if (servicio.error(); as e) {
            <p class="error" role="alert">{{ e }}</p>
            <div class="acciones"><button type="button" class="boton" (click)="servicio.cargarLista(s.codigo)">Reintentar</button></div>
          } @else if (servicio.cargando()) {
            <p class="suave">Cargando fotos…</p>
          } @else if (grupos().length === 0) {
            <p class="suave">Esta mesa aún no tiene fotos de actas.</p>
          }
          @for (g of grupos(); track g.tipo) {
            <section [attr.aria-label]="g.texto">
              <h3 class="actas-grupo">{{ g.texto }} <span class="suave">({{ g.actas.length }})</span></h3>
              <ul class="actas-lista">
                @for (a of g.actas; track a.id; let i = $index) {
                  <li>
                    <button
                      type="button"
                      class="acta-miniatura"
                      [attr.data-acta]="a.id"
                      [attr.aria-label]="'Ver foto ' + (i + 1) + ' del ' + g.texto.toLowerCase() + ', subida por ' + quien(a)"
                      (click)="ver(a.id)"
                    >
                      <span class="acta-imagen">
                        @if (servicio.urls()[a.id]; as u) {
                          <img [src]="seguro(u)" alt="" loading="lazy" />
                        } @else if (servicio.fallidas().has(a.id)) {
                          <span class="suave">No se pudo cargar</span>
                        } @else {
                          <span class="suave">Cargando…</span>
                        }
                      </span>
                      <span class="acta-pie">
                        <strong>{{ quien(a) }}</strong>
                        <small class="suave">{{ hora(a.recibidaEn) }} · {{ tamano(a.bytes) }}</small>
                      </span>
                    </button>
                    @if (servicio.fallidas().has(a.id)) {
                      <button type="button" class="boton mini" (click)="servicio.reintentar(a.id)">Reintentar</button>
                    }
                  </li>
                }
              </ul>
            </section>
          }
        </div>
      </div>

      @if (actual(); as a) {
        <div class="dialogo visor-grande" role="dialog" aria-modal="true" aria-labelledby="visor-titulo" #visor>
          <header class="visor-barra">
            <h2 id="visor-titulo">{{ tituloGrande() }}</h2>
            <div class="visor-acciones">
              <button type="button" class="boton mini" (click)="anterior()" [disabled]="indice() <= 0" aria-label="Foto anterior">◀</button>
              <button type="button" class="boton mini" (click)="siguiente()" [disabled]="indice() >= plano().length - 1" aria-label="Foto siguiente">▶</button>
              <button type="button" class="boton mini" (click)="alternarModo()" [attr.aria-pressed]="modo() === 'real'">
                {{ modo() === 'real' ? 'Ajustar' : 'Tamaño real' }}
              </button>
              <button type="button" class="boton mini" (click)="zoomMas(-0.5)" aria-label="Alejar" [disabled]="modo() === 'ajustar' && zoom() <= 1">−</button>
              <button type="button" class="boton mini" (click)="zoomMas(0.5)" aria-label="Acercar">+</button>
              @if (descarga(); as d) {
                <a class="boton mini primario" [href]="d.url" [attr.download]="d.nombre">Descargar</a>
              }
              <button type="button" class="boton mini" (click)="cerrarGrande()" aria-label="Cerrar la foto" #cerrarGrandeBtn>✕</button>
            </div>
          </header>
          <p class="suave visor-sub">{{ quien(a) }} · {{ hora(a.recibidaEn) }}</p>
          <div
            class="visor-lienzo"
            #lienzo
            tabindex="0"
            aria-label="Foto del acta; flechas izquierda y derecha para cambiar de foto"
            (wheel)="rueda($event)"
            (pointerdown)="puntoAbajo($event)"
            (pointermove)="puntoMueve($event)"
            (pointerup)="puntoArriba($event)"
            (pointercancel)="puntoArriba($event)"
          >
            @if (servicio.urls()[a.id]; as u) {
              <img
                [src]="seguro(u)"
                [alt]="'Acta, ' + tituloGrande()"
                [class.real]="modo() === 'real'"
                [style.width]="modo() === 'ajustar' && zoom() > 1 ? zoom() * 100 + '%' : null"
                [style.max-width]="modo() === 'ajustar' && zoom() > 1 ? 'none' : null"
                [style.max-height]="modo() === 'ajustar' && zoom() > 1 ? 'none' : null"
                draggable="false"
              />
            } @else {
              <p class="suave">Cargando…</p>
            }
          </div>
        </div>
      }
    }
  `,
})
export class ActasVisor {
  protected readonly servicio = inject(ActasServicio);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly solicitud = this.servicio.solicitud;
  protected readonly grupos = computed(() => agruparActas(this.servicio.actas()));
  protected readonly plano = computed(() => ordenPlano(this.grupos()));

  /** Id de la foto en grande, o null. */
  protected readonly abierta = signal<number | null>(null);
  protected readonly modo = signal<'ajustar' | 'real'>('ajustar');
  protected readonly zoom = signal(1);

  protected readonly indice = computed(() => this.plano().findIndex((a) => a.id === this.abierta()));
  protected readonly actual = computed<Acta | null>(() => this.plano()[this.indice()] ?? null);

  protected readonly tituloGrande = computed(() => {
    const a = this.actual();
    if (!a) return '';
    const g = this.grupos().find((x) => x.tipo === a.tipo);
    return `${g?.texto ?? a.tipo}, foto ${(g?.actas.findIndex((x) => x.id === a.id) ?? 0) + 1} de ${g?.actas.length ?? 1}`;
  });

  protected readonly descarga = computed<{ url: SafeUrl; nombre: string } | null>(() => {
    const a = this.actual();
    const u = a ? this.servicio.urls()[a.id] : undefined;
    if (!a || !u) return null;
    const g = this.grupos().find((x) => x.tipo === a.tipo);
    const n = (g?.actas.findIndex((x) => x.id === a.id) ?? 0) + 1;
    return { url: this.seguro(u), nombre: nombreFichero(a.mesa, a.tipo, n, a.contentType) };
  });

  private disparador: HTMLElement | null = null;
  private punteros = new Map<number, { x: number; y: number }>();
  private distanciaInicial = 0;
  private zoomInicial = 1;
  private arrastre: { x: number; y: number; sx: number; sy: number } | null = null;

  constructor() {
    effect(() => {
      const s = this.solicitud();
      untracked(() => {
        document.body.classList.toggle('con-dialogo', !!s);
        this.abierta.set(null);
        if (s) {
          this.disparador = document.activeElement as HTMLElement | null;
          setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.dialogo-actas .cerrar')?.focus());
        }
      });
    });
    // Foto en grande: enfoca el lienzo al abrir y reinicia el zoom al cambiar de foto.
    effect(() => {
      const id = this.abierta();
      untracked(() => {
        this.modo.set('ajustar');
        this.zoom.set(1);
        if (id !== null) setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.visor-lienzo')?.focus());
      });
    });
  }

  protected seguro(url: string): SafeUrl {
    return this.sanitizer.bypassSecurityTrustUrl(url);
  }
  protected quien = quienSubio;
  protected hora = formatoHora;
  protected tamano = formatoTamano;

  protected ver(id: number): void {
    this.abierta.set(id);
  }

  protected cerrarGrande(): void {
    const id = this.abierta();
    this.abierta.set(null);
    setTimeout(() => {
      const b = id === null ? null : this.el.nativeElement.querySelector<HTMLElement>(`[data-acta="${id}"]`);
      (b ?? this.el.nativeElement.querySelector<HTMLElement>('.acta-miniatura'))?.focus();
    });
  }

  protected cerrar(): void {
    this.servicio.cerrar();
    const d = this.disparador;
    this.disparador = null;
    setTimeout(() => d?.isConnected && d.focus());
  }

  protected anterior(): void {
    this.mover(-1);
  }
  protected siguiente(): void {
    this.mover(1);
  }
  private mover(d: number): void {
    const p = this.plano();
    const i = this.indice() + d;
    if (i >= 0 && i < p.length) this.abierta.set(p[i].id);
  }

  protected alternarModo(): void {
    this.modo.update((m) => (m === 'ajustar' ? 'real' : 'ajustar'));
    this.zoom.set(1);
  }

  protected zoomMas(paso: number): void {
    if (this.modo() === 'real') this.modo.set('ajustar');
    this.zoom.update((z) => limitarZoom(z + paso));
  }

  protected rueda(e: WheelEvent): void {
    if (this.modo() === 'real') return;
    e.preventDefault();
    this.zoom.update((z) => limitarZoom(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15)));
  }

  protected puntoAbajo(e: PointerEvent): void {
    const lienzo = e.currentTarget as HTMLElement;
    lienzo.setPointerCapture?.(e.pointerId);
    this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.punteros.size === 2) {
      this.distanciaInicial = this.distancia();
      this.zoomInicial = this.zoom();
      this.arrastre = null;
    } else {
      this.arrastre = { x: e.clientX, y: e.clientY, sx: lienzo.scrollLeft, sy: lienzo.scrollTop };
    }
  }

  protected puntoMueve(e: PointerEvent): void {
    if (!this.punteros.has(e.pointerId)) return;
    this.punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.punteros.size === 2 && this.distanciaInicial > 0) {
      if (this.modo() === 'real') this.modo.set('ajustar');
      this.zoom.set(limitarZoom((this.zoomInicial * this.distancia()) / this.distanciaInicial));
    } else if (this.arrastre) {
      const l = e.currentTarget as HTMLElement;
      l.scrollLeft = this.arrastre.sx - (e.clientX - this.arrastre.x);
      l.scrollTop = this.arrastre.sy - (e.clientY - this.arrastre.y);
    }
  }

  protected puntoArriba(e: PointerEvent): void {
    this.punteros.delete(e.pointerId);
    this.arrastre = null;
    this.distanciaInicial = 0;
  }

  private distancia(): number {
    const [a, b] = [...this.punteros.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  /** Teclado global mientras el visor está abierto: Escape, flechas y atrapar el foco. */
  protected tecla(e: KeyboardEvent): void {
    if (!this.solicitud()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.abierta() !== null) this.cerrarGrande();
      else this.cerrar();
    } else if (this.abierta() !== null && e.key === 'ArrowLeft') {
      e.preventDefault();
      this.anterior();
    } else if (this.abierta() !== null && e.key === 'ArrowRight') {
      e.preventDefault();
      this.siguiente();
    } else if (e.key === 'Tab') {
      const capa = this.el.nativeElement.querySelector<HTMLElement>(this.abierta() !== null ? '.visor-grande' : '.dialogo-actas');
      const f = capa ? [...capa.querySelectorAll<HTMLElement>(FOCUSABLES)] : [];
      if (!f.length) return;
      const primero = f[0];
      const ultimo = f[f.length - 1];
      const activo = document.activeElement;
      if (!capa!.contains(activo)) {
        e.preventDefault();
        primero.focus();
      } else if (e.shiftKey && activo === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && activo === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    }
  }
}
