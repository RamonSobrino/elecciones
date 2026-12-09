import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ColaFotos } from '../actas/cola-fotos';
import { ColaEnvios } from '../envios/cola-envios';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';

@Component({
  selector: 'app-entrar',
  template: `
    <h1>Interventores</h1>
    <p class="suave">Entra con tu usuario para enviar los datos de tu mesa o de tu concejo.</p>
    <form (submit)="entrar($event)">
      <label for="usuario">Usuario</label>
      <input id="usuario" name="usuario" autocomplete="username" autocapitalize="none" [value]="usuario()"
             (input)="usuario.set($any($event.target).value)" />
      <label for="clave">Clave</label>
      <input id="clave" name="clave" type="password" autocomplete="current-password" [value]="clave()"
             (input)="clave.set($any($event.target).value)" />
      @if (sesion.avisoEntrada()) {
        <p class="aviso-local" role="status">{{ sesion.avisoEntrada() }}</p>
      }
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button class="boton" type="submit" [disabled]="trabajando() || !usuario().trim() || !clave()">
        {{ trabajando() ? 'Entrando...' : 'Entrar' }}
      </button>
    </form>
  `,
})
export class Entrar {
  private readonly api = inject(ApiServidor);
  private readonly cola = inject(ColaEnvios);
  private readonly fotos = inject(ColaFotos);
  private readonly operaciones = inject(ColaOperaciones);
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);

  protected readonly usuario = signal('');
  protected readonly clave = signal('');
  protected readonly error = signal('');
  protected readonly trabajando = signal(false);

  constructor() {
    if (this.sesion.activa()) void this.router.navigateByUrl('/mesa');
  }

  protected async entrar(ev: Event): Promise<void> {
    ev.preventDefault();
    this.error.set('');
    this.sesion.avisoEntrada.set('');
    this.trabajando.set(true);
    try {
      await this.api.entrar(this.usuario().trim(), this.clave());
      void this.cola.sesionRenovada();
      void this.operaciones.sesionRenovada().then(() => this.fotos.sesionRenovada());
      await this.router.navigateByUrl(this.sesion.debeCambiarPassword() ? '/cambiar-password' : '/mesa');
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : 'No se pudo entrar.');
    } finally {
      this.trabajando.set(false);
    }
  }
}
