import { Component, computed, inject, input, signal } from '@angular/core';
import { FotoActaComponente } from '../actas/foto-acta';
import { Mesa } from '../dominio/modelos';
import { ColaFotos } from '../actas/cola-fotos';
import { ColaOperaciones } from './cola-operaciones';
import { LIMITE_OBSERVACIONES, horaActual, horaCorta, validarConstitucion } from './modelos-jornada';

/** Lo que se muestra de la constitución: lo último guardado (en el móvil o en el servidor). */
export interface ResumenConstitucion {
  constituida: boolean;
  hora: string;
  observaciones: string;
  /** pendiente = guardada en el móvil, aún sin llegar al servidor. */
  estado: 'pendiente' | 'enviado';
  deCoordinacion: boolean;
}

/** Tarjeta «Constitución de la mesa» de Mi mesa (y de cada mesa del apoderado). */
@Component({
  selector: 'app-tarjeta-constitucion',
  imports: [FotoActaComponente],
  template: `
    <section class="tarjeta" aria-labelledby="constitucion-titulo">
      <h2 id="constitucion-titulo">Constitución de la mesa</h2>
      @if (resumen(); as r) {
        <div class="linea">
          <strong>{{ r.constituida ? 'Constituida a las ' + r.hora : 'No constituida' }}</strong>
          <span [class]="'estado estado-' + (r.estado === 'pendiente' ? 'pendiente' : 'enviado')">
            {{ r.estado === 'pendiente' ? 'Pendiente de enviar' : 'Enviado' }}
          </span>
        </div>
        @if (r.observaciones) {
          <p class="suave">{{ r.observaciones }}</p>
        }
      } @else {
        <p class="estado estado-sin">Sin enviar</p>
      }
      @if (rechazo(); as e) {
        @for (motivo of e; track motivo) {
          <p class="error" role="alert">{{ motivo }}</p>
        }
      }
      @if (bloqueada()) {
        <p class="aviso-local" role="status">{{ avisoBloqueo }}</p>
      } @else if (!formulario()) {
        <button class="boton secundario" type="button" (click)="abrir()">{{ resumen() ? 'Corregir' : 'Confirmar constitución' }}</button>
      } @else {
        <p class="etiqueta" id="pregunta-constituida">¿Se ha constituido la mesa?</p>
        <div class="opciones" role="group" aria-labelledby="pregunta-constituida">
          <button class="opcion" type="button" [attr.aria-pressed]="constituida() === true" [class.elegida]="constituida() === true" (click)="constituida.set(true)">Sí</button>
          <button class="opcion" type="button" [attr.aria-pressed]="constituida() === false" [class.elegida]="constituida() === false" (click)="constituida.set(false)">No</button>
        </div>
        @if (constituida() === true) {
          <label for="hora-constitucion">Hora de constitución</label>
          <input id="hora-constitucion" type="time" [value]="hora()" (input)="hora.set($any($event.target).value)" />
        }
        <label for="obs-constitucion">Observaciones (opcional)</label>
        <textarea id="obs-constitucion" rows="2" [attr.maxlength]="limiteObs" [value]="observaciones()"
                  (input)="observaciones.set($any($event.target).value)"></textarea>
        @for (e of errores(); track e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        <button class="boton" type="button" (click)="guardar()" [disabled]="guardando()">Guardar constitución</button>
        @if (resumen()) {
          <button class="boton secundario" type="button" (click)="editando.set(false)">Cancelar</button>
        }
      }
      <app-foto-acta [mesa]="mesa().codigo" tipo="CONSTITUCION" titulo="Foto del acta de constitución (opcional)"
                     objeto="del acta de constitución" [enServidor]="mesa().actas?.['CONSTITUCION'] ?? 0" />
    </section>
  `,
  styles: `
    .etiqueta { font-weight: 700; margin: 16px 0 6px; }
    .opciones { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .opcion { font: inherit; font-size: 1.3rem; font-weight: 800; min-height: 64px; border: 3px solid var(--primario); border-radius: 12px; background: #fff; color: var(--primario); }
    .opcion.elegida { background: var(--primario); color: #fff; }
  `,
})
export class TarjetaConstitucion {
  private readonly ops = inject(ColaOperaciones);
  private readonly fotos = inject(ColaFotos);

  readonly mesa = input.required<Mesa>();

  protected readonly limiteObs = LIMITE_OBSERVACIONES;
  protected readonly avisoBloqueo = 'Dato fijado por coordinación. Ya no se puede modificar desde la app.';
  protected readonly constituida = signal<boolean | null>(null);
  protected readonly hora = signal(horaActual());
  protected readonly observaciones = signal('');
  protected readonly editando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errores = signal<string[]>([]);

  protected readonly bloqueada = computed(() => this.mesa().constitucion?.deCoordinacion === true);

  protected readonly resumen = computed<ResumenConstitucion | null>(() => {
    const servidor = this.mesa().constitucion;
    const local = this.ops.ultimaConstitucion(this.mesa().codigo);
    // Lo de coordinación manda; si no, lo último guardado en este móvil (si no fue rechazado) o el servidor.
    if (local && local.estado !== 'rechazado' && !this.bloqueada()) {
      return {
        constituida: local.constituida,
        hora: horaCorta(local.hora),
        observaciones: local.observaciones ?? '',
        estado: local.estado === 'pendiente' ? 'pendiente' : 'enviado',
        deCoordinacion: false,
      };
    }
    if (servidor) {
      return {
        constituida: servidor.constituida,
        hora: horaCorta(servidor.hora),
        observaciones: servidor.observaciones ?? '',
        estado: 'enviado',
        deCoordinacion: servidor.deCoordinacion === true,
      };
    }
    return null;
  });

  /** Motivos del último intento rechazado (p. ej. 409), mientras no haya otro posterior. */
  protected readonly rechazo = computed<string[] | null>(() => {
    const local = this.ops.ultimaConstitucion(this.mesa().codigo);
    return local?.estado === 'rechazado' ? (local.errores ?? ['El servidor rechazó el envío.']) : null;
  });

  /** Sin dato todavía el formulario está abierto; con dato, solo al pulsar «Corregir». */
  protected readonly formulario = computed(() => this.editando() || (!this.resumen() && !this.bloqueada()));

  protected abrir(): void {
    const r = this.resumen();
    this.constituida.set(r ? r.constituida : null);
    this.hora.set(r?.constituida && r.hora ? r.hora : horaActual());
    this.observaciones.set(r?.observaciones ?? '');
    this.errores.set([]);
    this.editando.set(true);
  }

  protected async guardar(): Promise<void> {
    if (this.guardando() || this.bloqueada()) return;
    const errores = validarConstitucion(this.constituida(), this.hora(), this.observaciones());
    this.errores.set(errores);
    if (errores.length) return;
    this.guardando.set(true);
    try {
      // Primero a local (no se pierde aunque se cierre la app); el envío sale después.
      await this.ops.encolarConstitucion({
        mesa: this.mesa().codigo,
        constituida: this.constituida() as boolean,
        ...(this.constituida() ? { hora: this.hora() } : {}),
        observaciones: this.observaciones().trim(),
      });
      this.editando.set(false);
      void this.ops.procesar({ forzar: true }).then(() => this.fotos.procesar({ forzar: true }));
    } finally {
      this.guardando.set(false);
    }
  }
}
