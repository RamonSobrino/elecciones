import { HttpClient } from '@angular/common/http';
import { Component, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { environment } from '../../environments/environment';
import { MesaPendiente, TipoPendiente } from '../modelo';
import { EdicionServicio } from '../nucleo/edicion.servicio';

const TIPOS: { valor: TipoPendiente; texto: string }[] = [
  { valor: 'CONSTITUCION', texto: 'Constitución de la mesa' },
  { valor: 'PARTICIPACION_12', texto: 'Participación 12 h' },
  { valor: 'PARTICIPACION_14', texto: 'Participación 14 h' },
  { valor: 'PARTICIPACION_16', texto: 'Participación 16 h' },
  { valor: 'PARTICIPACION_18', texto: 'Participación 18 h' },
  { valor: 'ESCRUTINIO', texto: 'Escrutinio autonómico' },
  { valor: 'ESCRUTINIO_MUNICIPAL', texto: 'Escrutinio municipal' },
];

@Component({
  selector: 'app-pendientes',
  template: `
    <section class="tarjeta">
      <div class="herramientas">
        <div class="pestanas pequenas" role="tablist" aria-label="Tipo de dato pendiente">
          @for (t of tipos; track t.valor) {
            <button type="button" role="tab" [attr.aria-selected]="tipo() === t.valor" [class.activa]="tipo() === t.valor" (click)="elegir(t.valor)">
              {{ t.texto }}
            </button>
          }
        </div>
        <button class="boton" type="button" (click)="cargar()" [disabled]="cargando()">
          {{ cargando() ? 'Actualizando…' : 'Actualizar' }}
        </button>
      </div>

      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      @if (lista(); as l) {
        <p class="suave">{{ l.length }} mesas sin dato de «{{ nombreTipo() }}» en {{ grupos().length }} concejos.</p>
        @for (g of grupos(); track g.concejo) {
          <details class="grupo" open>
            <summary><strong>{{ g.concejo }}</strong> <span class="insignia">{{ g.mesas.length }}</span></summary>
            <ul class="pendientes">
              @for (m of g.mesas; track m.codigo) {
                <li>
                  <div class="mesa-id">
                    <span class="codigo">{{ m.codigo }}</span>
                    <span class="local">{{ m.colegio }}@if (m.localidad) { <small class="suave">{{ m.localidad }}</small> }</span>
                  </div>
                  <div class="interventores">
                    @for (i of m.interventores; track $index) {
                      <span>{{ i.nombre }}@if (i.perfil === 'APODERADO') { <span class="etiqueta perfil apoderado" title="Apoderado: puede enviar datos de todas las mesas del concejo">apoderado</span> }
                        @if (i.telefono) { <a [href]="'tel:' + i.telefono">{{ i.telefono }}</a> }
                      </span>
                    } @empty {
                      <span class="suave">Sin interventores asignados</span>
                    }
                  </div>
                  <div class="accion-mesa">
                    @if (tipo() !== 'CONSTITUCION') {
                    <button type="button" class="boton mini primario" (click)="introducir(m.codigo)" [attr.aria-label]="'Introducir ' + nombreTipo() + ' de la mesa ' + m.codigo">Introducir</button>
                    }
                  </div>
                </li>
              }
            </ul>
          </details>
        } @empty {
          <p class="ok-texto">No queda ninguna mesa pendiente.</p>
        }
      }
    </section>
  `,
})
export class Pendientes implements OnInit {
  private readonly http = inject(HttpClient);

  protected readonly tipos = TIPOS;
  protected readonly tipo = signal<TipoPendiente>('PARTICIPACION_14');
  protected readonly lista = signal<MesaPendiente[] | null>(null);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly edicion = inject(EdicionServicio);
  private peticion = 0;
  private guardadosVistos = this.edicion.guardados();

  constructor() {
    // Tras guardar un dato desde el formulario, la mesa deja de estar pendiente: se recarga la lista.
    effect(() => {
      const n = this.edicion.guardados();
      untracked(() => {
        if (n === this.guardadosVistos) return;
        this.guardadosVistos = n;
        this.cargar();
      });
    });
  }

  protected readonly nombreTipo = computed(() => TIPOS.find((t) => t.valor === this.tipo())?.texto ?? '');

  protected readonly grupos = computed(() => {
    const porConcejo = new Map<string, MesaPendiente[]>();
    for (const m of this.lista() ?? []) {
      const l = porConcejo.get(m.concejo) ?? [];
      l.push(m);
      porConcejo.set(m.concejo, l);
    }
    return [...porConcejo.entries()]
      .sort(([a], [b]) => a.localeCompare(b, 'es'))
      .map(([concejo, mesas]) => ({ concejo, mesas: mesas.sort((a, b) => a.codigo.localeCompare(b.codigo)) }));
  });

  ngOnInit(): void {
    this.cargar();
  }

  protected introducir(codigo: string): void {
    const tipo = this.tipo();
    if (tipo === 'CONSTITUCION') return; // la constitución la confirma el interventor desde la app
    if (!this.edicion.abrir(codigo, tipo)) this.error.set('Los datos de la mesa aún no se han cargado en el panel. Inténtalo de nuevo en unos segundos.');
  }

  protected elegir(t: TipoPendiente): void {
    this.tipo.set(t);
    this.cargar();
  }

  protected cargar(): void {
    const id = ++this.peticion;
    this.cargando.set(true);
    this.error.set(null);
    this.http
      .get<MesaPendiente[]>(`${environment.urlApi}/coordinacion/mesas-pendientes`, { params: { tipo: this.tipo() } })
      .subscribe({
        next: (l) => {
          if (id !== this.peticion) return;
          this.lista.set(l);
          this.cargando.set(false);
        },
        error: () => {
          if (id !== this.peticion) return;
          this.cargando.set(false);
          this.error.set('No se pudo cargar la lista de pendientes.');
        },
      });
  }
}
