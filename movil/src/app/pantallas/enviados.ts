import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ETIQUETA_TIPO, Envio } from '../dominio/modelos';
import { ColaEnvios } from '../envios/cola-envios';
import { ColaFotos } from '../actas/cola-fotos';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { ETIQUETA_CATEGORIA, Operacion } from '../jornada/modelos-jornada';

@Component({
  selector: 'app-enviados',
  imports: [DatePipe],
  template: `
    <h1>Enviados</h1>
    <button class="boton" (click)="reintentar()" [disabled]="cola.enviando()">
      {{ cola.enviando() ? 'Enviando...' : 'Reintentar ahora' }}
    </button>
    @if (cola.pendientes().length + ops.pendientes().length) {
      <p class="suave">{{ cola.pendientes().length + ops.pendientes().length }} pendiente(s). Se reintentan solos al volver la red.</p>
    }
    @for (o of operaciones(); track o.uuidCliente) {
      <section class="tarjeta">
        <div class="linea">
          <strong>{{ tituloOperacion(o) }}</strong>
          <span [class]="'estado estado-' + o.estado">{{ textoOperacion(o) }}</span>
        </div>
        <p class="suave">Mesa {{ o.mesa }} · {{ o.creadoEnMovil | date: 'dd/MM HH:mm:ss' }}</p>
        @for (motivo of o.errores ?? []; track motivo) {
          <p class="error">{{ motivo }}</p>
        }
        @if (o.estado === 'pendiente' && o.ultimoError) {
          <p class="suave">Último intento: {{ o.ultimoError }}</p>
        }
      </section>
    }
    @for (e of lista(); track e.uuidCliente) {
      <section class="tarjeta">
        <div class="linea">
          <strong>{{ etiqueta[e.tipo] }}</strong>
          <span [class]="'estado estado-' + (e.estado === 'aceptado' ? 'pendiente' : e.estado)">
            {{ texto(e) }}
          </span>
        </div>
        <p class="suave">Mesa {{ e.mesa }} · {{ e.creadoEnMovil | date: 'dd/MM HH:mm:ss' }} · {{ e.votantes }} votantes</p>
        @for (motivo of e.errores ?? []; track motivo) {
          <p class="error">{{ motivo }}</p>
        }
        @if (e.estado === 'pendiente' && e.ultimoError) {
          <p class="suave">Último intento: {{ e.ultimoError }}</p>
        }
      </section>
    } @empty {
      @if (!operaciones().length) {
        <p>Todavía no has enviado nada.</p>
      }
    }
  `,
})
export class Enviados {
  protected readonly cola = inject(ColaEnvios);
  protected readonly etiqueta = ETIQUETA_TIPO;
  protected readonly ops = inject(ColaOperaciones);
  private readonly fotos = inject(ColaFotos);
  protected readonly operaciones = computed(() => [...this.ops.operaciones()].reverse());
  protected readonly lista = computed(() => [...this.cola.envios()].reverse());

  protected texto(e: Envio): string {
    if (e.estado === 'enviado') return e.version ? `Enviado v${e.version}` : 'Enviado';
    if (e.estado === 'aceptado') return 'Aceptado, procesando';
    return e.estado === 'pendiente' ? 'Pendiente' : 'Rechazado';
  }

  protected tituloOperacion(o: Operacion): string {
    return o.clase === 'CONSTITUCION' ? 'Constitución de la mesa' : `Incidencia: ${ETIQUETA_CATEGORIA[o.categoria] ?? o.categoria}`;
  }

  protected textoOperacion(o: Operacion): string {
    return o.estado === 'enviado' ? 'Enviado' : o.estado === 'pendiente' ? 'Pendiente' : 'Rechazado';
  }

  protected reintentar(): void {
    void this.cola.procesar({ forzar: true });
    void this.ops.procesar({ forzar: true }).then(() => this.fotos.procesar({ forzar: true }));
  }
}
