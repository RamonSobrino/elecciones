import { Component, DestroyRef, computed, inject, input, signal } from '@angular/core';
import { ColaFotos } from '../actas/cola-fotos';
import { LIMITE_FOTOS } from '../actas/modelos-actas';
import { Mesa } from '../dominio/modelos';
import { ApiServidor } from '../nucleo/api-servidor';
import { ColaOperaciones } from './cola-operaciones';
import {
  CATEGORIAS,
  CategoriaIncidencia,
  ETIQUETA_CATEGORIA,
  ETIQUETA_ESTADO_INCIDENCIA,
  ETIQUETA_GRAVEDAD,
  EstadoIncidencia,
  GRAVEDADES,
  Gravedad,
  IncidenciaServidor,
  LIMITE_DESCRIPCION,
  validarIncidencia,
} from './modelos-jornada';

/** Una fila de la lista «Mis incidencias»: lo guardado en el móvil o lo que ya tiene el servidor. */
export interface FilaIncidencia {
  clave: string;
  categoria: string;
  gravedad: string;
  descripcion: string;
  /** 'PENDIENTE' y 'RECHAZADA' son locales (aún sin servidor); el resto, el estado del servidor. */
  estado: string;
  nota: string;
  errores: string[];
  fotos: number;
  fotosPendientes: number;
}

interface Archivo {
  archivo: File;
  url: string;
}

/** Tarjeta «Incidencias»: nueva incidencia (con fotos opcionales) y lista de las mías con la respuesta de coordinación. */
@Component({
  selector: 'app-tarjeta-incidencias',
  template: `
    <section class="tarjeta" aria-labelledby="incidencias-titulo">
      <h2 id="incidencias-titulo">Incidencias</h2>
      @if (!abierto()) {
        <button class="boton" type="button" (click)="abrir()">Nueva incidencia</button>
      } @else {
        <label for="cat-incidencia">Categoría</label>
        <select id="cat-incidencia" [value]="categoria()" (change)="categoria.set($any($event.target).value)">
          <option value="">Elige una categoría</option>
          @for (c of categorias; track c) {
            <option [value]="c">{{ etiquetaCategoria[c] }}</option>
          }
        </select>

        <p class="etiqueta" id="grav-incidencia">Gravedad</p>
        <div class="opciones" role="group" aria-labelledby="grav-incidencia">
          @for (g of gravedades; track g) {
            <button type="button" [class]="'opcion grav-' + g" [class.elegida]="gravedad() === g" [attr.aria-pressed]="gravedad() === g"
                    (click)="gravedad.set(g)">{{ etiquetaGravedad[g] }}</button>
          }
        </div>

        <label for="desc-incidencia">Qué pasa</label>
        <textarea id="desc-incidencia" rows="4" [attr.maxlength]="limiteDescripcion" [value]="descripcion()"
                  (input)="descripcion.set($any($event.target).value)"></textarea>
        <p class="suave" aria-live="polite">{{ descripcion().length }} / {{ limiteDescripcion }}</p>

        <p class="etiqueta">Fotos (opcional)</p>
        <input #camara type="file" accept="image/*" capture="environment" hidden aria-label="Hacer foto de la incidencia" (change)="elegida($event)" />
        <input #galeria type="file" accept="image/*" hidden aria-label="Elegir foto de la galería" (change)="elegida($event)" />
        <button class="boton secundario" type="button" [disabled]="archivos().length >= limiteFotos" (click)="camara.click()">Hacer foto</button>
        <button class="boton secundario" type="button" [disabled]="archivos().length >= limiteFotos" (click)="galeria.click()">Elegir de la galería</button>
        @if (archivos().length) {
          <ul class="previas" aria-label="Fotos de la incidencia">
            @for (a of archivos(); track a.url; let i = $index) {
              <li>
                <img [src]="a.url" [alt]="'Foto ' + (i + 1) + ' de la incidencia'" width="72" height="72" />
                <button class="mini" type="button" (click)="quitar(i)" [attr.aria-label]="'Quitar la foto ' + (i + 1)">Quitar</button>
              </li>
            }
          </ul>
        }

        @for (e of errores(); track e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        <button class="boton" type="button" (click)="enviar()" [disabled]="guardando()">Enviar incidencia</button>
        <button class="boton secundario" type="button" (click)="cerrar()" [disabled]="guardando()">Cancelar</button>
      }

      @if (aviso()) {
        <p class="aviso-local" role="status">{{ aviso() }}</p>
      }
      <h3>Mis incidencias</h3>
      <button class="boton secundario" type="button" (click)="actualizar()" [disabled]="actualizando()">
        {{ actualizando() ? 'Actualizando...' : 'Actualizar incidencias' }}
      </button>
      @for (f of filas(); track f.clave) {
        <article class="incidencia">
          <div class="linea">
            <strong>{{ etiquetaCategoria[f.categoria] ?? f.categoria }}</strong>
            <span [class]="'estado ' + claseEstado(f.estado)">{{ textoEstado(f.estado) }}</span>
          </div>
          <p class="suave">Gravedad {{ etiquetaGravedad[f.gravedad] ?? f.gravedad }}</p>
          <p>{{ f.descripcion }}</p>
          @if (f.fotos) {
            <p class="suave">{{ f.fotos }} foto(s){{ f.fotosPendientes ? ' · ' + f.fotosPendientes + ' pendiente(s) de subir' : '' }}</p>
          }
          @for (e of f.errores; track e) {
            <p class="error" role="alert">{{ e }}</p>
          }
          @if (f.nota) {
            <p class="nota"><strong>Coordinación:</strong> {{ f.nota }}</p>
          }
        </article>
      } @empty {
        <p class="suave">No has enviado ninguna incidencia de esta mesa.</p>
      }
    </section>
  `,
  styles: `
    select { width: 100%; font: inherit; font-size: 1.2rem; padding: 12px; min-height: 56px; border: 2px solid var(--borde); border-radius: 10px; background: #fff; color: var(--texto); }
    .etiqueta { font-weight: 700; margin: 16px 0 6px; }
    .opciones { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .opcion { font: inherit; font-size: 1.1rem; font-weight: 800; min-height: 60px; border: 3px solid var(--primario); border-radius: 12px; background: #fff; color: var(--primario); }
    .opcion.elegida { background: var(--primario); color: #fff; }
    .opcion.grav-ALTA { border-color: var(--error); color: var(--error); }
    .opcion.grav-ALTA.elegida { background: var(--error); color: #fff; }
    .previas { list-style: none; margin: 10px 0 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px; }
    .previas li { display: flex; flex-direction: column; gap: 4px; align-items: center; }
    .previas img { width: 72px; height: 72px; object-fit: cover; border-radius: 6px; background: #ddd; }
    .mini { font: inherit; font-weight: 700; min-height: 44px; padding: 6px 12px; border: 2px solid var(--primario); border-radius: 8px; background: #fff; color: var(--primario); }
    h3 { margin: 20px 0 0; font-size: 1.1rem; }
    .incidencia { background: #fff; border: 2px solid var(--borde); border-radius: 10px; padding: 10px; margin: 10px 0; overflow-wrap: anywhere; }
    .incidencia .estado { white-space: nowrap; }
    .nota { background: #e4efff; border-left: 6px solid var(--primario); padding: 8px 10px; border-radius: 6px; margin: 6px 0 0; }
  `,
})
export class TarjetaIncidencias {
  private readonly ops = inject(ColaOperaciones);
  private readonly fotos = inject(ColaFotos);
  private readonly api = inject(ApiServidor);

  readonly mesa = input.required<Mesa>();

  protected readonly categorias = CATEGORIAS;
  protected readonly gravedades = GRAVEDADES;
  protected readonly etiquetaCategoria: Record<string, string> = ETIQUETA_CATEGORIA;
  protected readonly etiquetaGravedad: Record<string, string> = ETIQUETA_GRAVEDAD;
  protected readonly limiteDescripcion = LIMITE_DESCRIPCION;
  protected readonly limiteFotos = LIMITE_FOTOS;

  protected readonly abierto = signal(false);
  protected readonly categoria = signal<CategoriaIncidencia | ''>('');
  protected readonly gravedad = signal<Gravedad | ''>('');
  protected readonly descripcion = signal('');
  protected readonly archivos = signal<Archivo[]>([]);
  protected readonly errores = signal<string[]>([]);
  protected readonly aviso = signal('');
  protected readonly guardando = signal(false);
  protected readonly actualizando = signal(false);

  constructor() {
    void this.api.refrescarIncidencias(); // al abrir: puede haber respuestas nuevas de coordinación
    inject(DestroyRef).onDestroy(() => this.liberarPrevias(this.archivos()));
  }

  protected readonly filas = computed<FilaIncidencia[]>(() => {
    const codigo = this.mesa().codigo;
    const delServidor = (this.api.incidencias() ?? []).filter((i) => i.mesa === codigo);
    const conocidas = new Set(delServidor.map((i) => i.uuidCliente).filter(Boolean));
    const locales = this.ops
      .incidenciasDe(codigo)
      .filter((o) => !conocidas.has(o.uuidCliente))
      .reverse()
      .map<FilaIncidencia>((o) => ({
        clave: o.uuidCliente,
        categoria: o.categoria,
        gravedad: o.gravedad,
        descripcion: o.descripcion,
        estado: o.estado === 'pendiente' ? 'PENDIENTE' : o.estado === 'rechazado' ? 'RECHAZADA' : 'ENVIADA',
        nota: '',
        errores: o.estado === 'rechazado' ? (o.errores ?? []) : o.estado === 'pendiente' && o.ultimoError ? [`${o.ultimoError} Se reintentará.`] : [],
        ...this.contarFotos(o.uuidCliente, 0),
      }));
    return [...locales, ...delServidor.map((i) => this.deServidor(i))];
  });

  private deServidor(i: IncidenciaServidor): FilaIncidencia {
    return {
      clave: i.uuidCliente ?? `srv-${i.id}`,
      categoria: String(i.categoria),
      gravedad: String(i.gravedad),
      descripcion: i.descripcion,
      estado: String(i.estado),
      nota: i.nota ?? '',
      errores: [],
      ...this.contarFotos(i.uuidCliente, i.fotos ?? 0),
    };
  }

  private contarFotos(uuid: string | undefined, enServidor: number): { fotos: number; fotosPendientes: number } {
    const f = uuid ? this.fotos.fotos().filter((x) => x.incidencia === uuid) : [];
    return { fotos: Math.max(enServidor, f.filter((x) => x.estado === 'subida').length) + f.filter((x) => x.estado !== 'subida').length, fotosPendientes: f.filter((x) => x.estado === 'pendiente').length };
  }

  protected textoEstado(estado: string): string {
    switch (estado) {
      case 'PENDIENTE': return 'Pendiente de enviar';
      case 'RECHAZADA': return 'Rechazada';
      case 'ENVIADA': return 'Enviada';
      default: return (ETIQUETA_ESTADO_INCIDENCIA as Record<string, string>)[estado as EstadoIncidencia] ?? estado;
    }
  }

  protected claseEstado(estado: string): string {
    if (estado === 'RESUELTA' || estado === 'ENVIADA') return 'estado-enviado';
    if (estado === 'RECHAZADA') return 'estado-rechazado';
    return 'estado-pendiente';
  }

  protected abrir(): void {
    this.errores.set([]);
    this.aviso.set('');
    this.abierto.set(true);
  }

  protected cerrar(): void {
    this.reiniciar();
    this.abierto.set(false);
  }

  protected elegida(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = ''; // permite volver a elegir el mismo archivo
    if (!archivo || this.archivos().length >= LIMITE_FOTOS) return;
    const url = typeof URL.createObjectURL === 'function' ? URL.createObjectURL(archivo) : '';
    this.archivos.update((l) => [...l, { archivo, url }]);
  }

  protected quitar(i: number): void {
    const l = this.archivos();
    this.liberarPrevias([l[i]]);
    this.archivos.set(l.filter((_, k) => k !== i));
  }

  protected async enviar(): Promise<void> {
    if (this.guardando()) return;
    const errores = validarIncidencia(this.categoria(), this.gravedad(), this.descripcion());
    this.errores.set(errores);
    if (errores.length) return;
    this.guardando.set(true);
    this.aviso.set('');
    try {
      // Primero a local (no se pierde aunque se cierre la app). Las fotos quedan ligadas al uuid de la
      // incidencia y esperan a que esta llegue al servidor.
      const op = await this.ops.encolarIncidencia({
        mesa: this.mesa().codigo,
        categoria: this.categoria() as CategoriaIncidencia,
        gravedad: this.gravedad() as Gravedad,
        descripcion: this.descripcion().trim(),
      });
      let falladas = 0;
      for (const a of this.archivos()) {
        try {
          await this.fotos.anadir(a.archivo, this.mesa().codigo, 'INCIDENCIA', 0, { incidencia: op.uuidCliente });
        } catch {
          falladas++;
        }
      }
      this.reiniciar();
      this.abierto.set(false);
      if (falladas) this.aviso.set(`La incidencia se guardó, pero ${falladas} foto(s) no se pudieron preparar.`);
      void this.ops.procesar({ forzar: true }).then(() => this.fotos.procesar({ forzar: true }));
    } finally {
      this.guardando.set(false);
    }
  }

  protected async actualizar(): Promise<void> {
    this.actualizando.set(true);
    try {
      await this.api.refrescarIncidencias();
    } finally {
      this.actualizando.set(false);
    }
  }

  private reiniciar(): void {
    this.categoria.set('');
    this.gravedad.set('');
    this.descripcion.set('');
    this.errores.set([]);
    this.liberarPrevias(this.archivos());
    this.archivos.set([]);
  }

  private liberarPrevias(l: Archivo[]): void {
    for (const a of l) if (a.url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(a.url);
  }
}
