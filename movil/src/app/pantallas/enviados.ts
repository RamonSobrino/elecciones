import { DatePipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ETIQUETA_TIPO, Envio } from '../dominio/modelos';
import { ColaEnvios } from '../envios/cola-envios';

@Component({
  selector: 'app-enviados',
  imports: [DatePipe],
  template: `
    <h1>Enviados</h1>
    <button class="boton" (click)="reintentar()" [disabled]="cola.enviando()">
      {{ cola.enviando() ? 'Enviando...' : 'Reintentar ahora' }}
    </button>
    @if (cola.pendientes().length) {
      <p class="suave">{{ cola.pendientes().length }} pendiente(s). Se reintentan solos al volver la red.</p>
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
      <p>Todavía no has enviado nada.</p>
    }
  `,
})
export class Enviados {
  protected readonly cola = inject(ColaEnvios);
  protected readonly etiqueta = ETIQUETA_TIPO;
  protected readonly lista = computed(() => [...this.cola.envios()].reverse());

  protected texto(e: Envio): string {
    if (e.estado === 'enviado') return e.version ? `Enviado v${e.version}` : 'Enviado';
    if (e.estado === 'aceptado') return 'Aceptado, procesando';
    return e.estado === 'pendiente' ? 'Pendiente' : 'Rechazado';
  }

  protected reintentar(): void {
    void this.cola.procesar({ forzar: true });
  }
}
