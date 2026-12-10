import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { mismoConcejo } from '../dominio/estado-mesa';
import { ColaEnvios } from '../envios/cola-envios';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';

/** Inicio del apoderado: sus concejos. */
@Component({
  selector: 'app-concejos',
  imports: [RouterLink],
  template: `
    <h1>Mis concejos</h1>
    <p class="suave">Hola, {{ sesion.nombre() }} · Apoderado.</p>
    @if (aviso()) {
      <p class="aviso-local" role="status">{{ aviso() }}</p>
    }
    @if (datos()) {
      @for (c of lista(); track c.ine) {
        <a class="tarjeta enlace-tarjeta" [routerLink]="['/concejos', c.ine]">
          <h2>{{ c.nombre }}</h2>
          <p class="suave">{{ c.mesas }} {{ c.mesas === 1 ? "mesa" : "mesas" }}</p>
        </a>
      } @empty {
        <p>No tienes ningún concejo asignado. Avisa a coordinación.</p>
      }
    } @else if (!cargando()) {
      <p class="error">No hay datos guardados. Conéctate a internet para cargarlos.</p>
    }
    <button class="boton secundario" (click)="cargar()" [disabled]="cargando()">Actualizar</button>
    <button class="boton secundario" (click)="salir()">Salir</button>
    @if (avisoSalir()) {
      <p class="error" role="alert">{{ avisoSalir() }}</p>
    }
  `,
})
export class Concejos {
  private readonly api = inject(ApiServidor);
  private readonly cola = inject(ColaEnvios);
  private readonly operaciones = inject(ColaOperaciones);
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);

  protected readonly datos = this.api.mesas;
  protected readonly cargando = signal(false);
  protected readonly aviso = signal('');
  protected readonly avisoSalir = signal('');

  protected readonly lista = computed(() => {
    const d = this.datos();
    return (d?.concejos ?? []).map((c) => ({ ...c, mesas: (d?.mesas ?? []).filter((m) => mismoConcejo(m.concejo, c.nombre)).length }));
  });

  constructor() {
    void this.cargar();
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.aviso.set('');
    try {
      await this.api.misMesas();
    } catch (e) {
      if ((e as { estado?: number }).estado === 401) this.sesion.marcarCaducada();
      else if (this.datos()) this.aviso.set('Sin conexión: se muestran los últimos datos guardados.');
    } finally {
      this.cargando.set(false);
    }
  }

  protected salir(): void {
    const n = this.cola.pendientes().length + this.operaciones.pendientes().length;
    if (n > 0) {
      this.avisoSalir.set(`Tienes ${n} envío(s) pendientes (datos, constitución o incidencias). No salgas hasta que se envíen.`);
      return;
    }
    this.sesion.cerrar();
    void this.router.navigateByUrl('/entrar');
  }
}
