import { Component, effect, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ColaEnvios } from './envios/cola-envios';
import { DisparadoresCola } from './envios/disparadores-cola';
import { Sesion } from './nucleo/sesion';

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
    @if (sesion.activa()) {
      <nav class="barra">
        <a routerLink="/mesa" routerLinkActive="activo">Mi mesa</a>
        <a routerLink="/enviados" routerLinkActive="activo">
          Enviados
          @if (cola.pendientes().length) {
            <span class="insignia">{{ cola.pendientes().length }}</span>
          }
        </a>
      </nav>
    }
  `,
})
export class App {
  protected readonly cola = inject(ColaEnvios);
  protected readonly disparadores = inject(DisparadoresCola);
  protected readonly sesion = inject(Sesion);
  private readonly router = inject(Router);

  constructor() {
    // Si el servidor rechaza el token al enviar, se pide volver a entrar sin perder nada.
    effect(() => {
      if (this.cola.sesionCaducada()) this.sesion.marcarCaducada();
    });
    effect(() => {
      if (this.sesion.caducada()) void this.router.navigateByUrl('/entrar');
    });
  }
}
