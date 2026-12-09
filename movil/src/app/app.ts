import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColaEnvios } from './envios/cola-envios';
import { DisparadoresCola } from './envios/disparadores-cola';
import { ColaOperaciones } from './jornada/cola-operaciones';
import { ApiServidor } from './nucleo/api-servidor';
import { Capacitor } from '@capacitor/core';
import { Sesion } from './nucleo/sesion';
import { etiquetaActiva } from './nucleo/servidor-activo';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (!disparadores.enLinea()) {
      <div class="aviso aviso-sinred" role="status">Sin conexión. Los envíos se guardan y salen solos al volver la red.</div>
    }
    @if (sesion.caducada()) {
      <div class="aviso aviso-error" role="alert">Tu sesión ha caducado. Vuelve a entrar; tus envíos pendientes se conservan.</div>
    }
    <main><router-outlet /></main>
    @if (nativa) {
      <p class="servidor-activo" style="text-align:center;font-size:.75rem;opacity:.6;margin:.25rem 0">Servidor: {{ servidor() }}</p>
    }
    @if (sesion.activa() && !sesion.debeCambiarPassword()) {
      <nav class="barra">
        @if (sesion.esApoderado()) {
          <a routerLink="/concejos" routerLinkActive="activo">Concejos</a>
        } @else {
          <a routerLink="/mesa" routerLinkActive="activo">Mi mesa</a>
        }
        <a routerLink="/enviados" routerLinkActive="activo">
          Enviados
          @if (cola.pendientes().length + operaciones.pendientes().length) {
            <span class="insignia">{{ cola.pendientes().length + operaciones.pendientes().length }}</span>
          }
        </a>
      </nav>
    }
  `,
})
export class App {
  protected readonly cola = inject(ColaEnvios);
  protected readonly operaciones = inject(ColaOperaciones);
  protected readonly disparadores = inject(DisparadoresCola);
  protected readonly sesion = inject(Sesion);
  protected readonly nativa = Capacitor.isNativePlatform();
  protected readonly servidor = etiquetaActiva;
  private readonly router = inject(Router);
  private readonly api = inject(ApiServidor);

  constructor() {
    // Si el servidor rechaza el token al enviar, se pide volver a entrar sin perder nada.
    effect(() => {
      if (this.cola.sesionCaducada()) this.sesion.marcarCaducada();
    });
    // Un rechazo (p. ej. dato fijado por coordinación) obliga a refrescar las mesas para bloquear ese dato.
    effect(() => {
      if (this.cola.rechazos() > 0) void this.api.refrescar();
    });
    effect(() => {
      if (this.operaciones.sesionCaducada()) this.sesion.marcarCaducada();
    });
    // Constitución o incidencia rechazadas (409: fijado por coordinación) o enviadas: se refrescan mesas e incidencias.
    effect(() => {
      if (this.operaciones.rechazos() > 0 || this.operaciones.enviadas() > 0) void this.api.refrescar();
    });
    // El servidor exige cambiar la clave: se lleva a esa pantalla.
    effect(() => {
      if (this.sesion.activa() && this.sesion.debeCambiarPassword()) void this.router.navigateByUrl('/cambiar-password');
    });
    effect(() => {
      if (this.sesion.caducada()) void this.router.navigateByUrl('/entrar');
    });
  }
}
