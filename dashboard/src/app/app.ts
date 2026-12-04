import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { filasResultado } from './nucleo/calculos';
import { PanelServicio } from './nucleo/panel.servicio';
import { Sesion } from './nucleo/sesion';
import { Ayuntamientos } from './pantallas/ayuntamientos';
import { Arbol } from './pantallas/arbol';
import { Cabecera } from './pantallas/cabecera';
import { ActasVisor } from './pantallas/actas';
import { Edicion } from './pantallas/edicion';
import { Entrada } from './pantallas/entrada';
import { Hemiciclo } from './pantallas/hemiciclo';
import { Pendientes } from './pantallas/pendientes';
import { Usuarios } from './pantallas/usuarios';
import { Resultados } from './pantallas/resultados';
import { Tarjetas } from './pantallas/tarjetas';

type Seccion = 'resultados' | 'mesas' | 'ayuntamientos' | 'pendientes' | 'usuarios';

@Component({
  selector: 'app-root',
  imports: [Entrada, Cabecera, Hemiciclo, Tarjetas, Resultados, Arbol, Ayuntamientos, Pendientes, Usuarios, Edicion, ActasVisor],
  template: `
    @if (!sesion.activa()) {
      <app-entrada />
    } @else {
      <app-cabecera (salir)="sesion.cerrar()" />
      <nav class="pestanas" role="tablist">
        <button type="button" role="tab" [attr.aria-selected]="seccion() === 'resultados'" [class.activa]="seccion() === 'resultados'" (click)="seccion.set('resultados')">Resultados</button>
        <button type="button" role="tab" [attr.aria-selected]="seccion() === 'mesas'" [class.activa]="seccion() === 'mesas'" (click)="seccion.set('mesas')">Mesas</button>
        <button type="button" role="tab" [attr.aria-selected]="seccion() === 'ayuntamientos'" [class.activa]="seccion() === 'ayuntamientos'" (click)="seccion.set('ayuntamientos')">Ayuntamientos</button>
        <button type="button" role="tab" [attr.aria-selected]="seccion() === 'pendientes'" [class.activa]="seccion() === 'pendientes'" (click)="seccion.set('pendientes')">Pendientes</button>
        <button type="button" role="tab" [attr.aria-selected]="seccion() === 'usuarios'" [class.activa]="seccion() === 'usuarios'" (click)="seccion.set('usuarios')">Usuarios</button>
      </nav>
      <main class="contenido">
        @if (panel.errorCarga()) {
          <p class="aviso" role="alert">{{ panel.errorCarga() }}</p>
        }
        @if (seccion() === 'usuarios') {
          <app-usuarios />
        } @else if (panel.panel(); as p) {
          @switch (seccion()) {
            @case ('resultados') {
              <div class="rejilla-principal">
                <app-hemiciclo [candidaturas]="p.candidaturas" [escanosPorSiglas]="p.asturias.escanos" [porcentajes]="porcentajes()" />
                <app-resultados [asturias]="p.asturias" [candidaturas]="p.candidaturas" />
              </div>
              <app-tarjetas [circunscripciones]="p.circunscripciones" [candidaturas]="p.candidaturas" />
            }
            @case ('mesas') {
              <app-arbol [circunscripciones]="p.circunscripciones" [candidaturas]="p.candidaturas" />
            }
            @case ('ayuntamientos') {
              <app-ayuntamientos [circunscripciones]="p.circunscripciones" [candidaturas]="p.candidaturas" [barrera]="p.barreraConcejales" />
            }
            @case ('pendientes') {
              <app-pendientes />
            }
          }
        } @else if (seccion() === 'pendientes') {
          <app-pendientes />
        } @else {
          <p class="suave cargando">Cargando datos…</p>
        }
      </main>
      <app-edicion />
      <app-actas />
    }
  `,
})
export class App {
  protected readonly sesion = inject(Sesion);
  protected readonly panel = inject(PanelServicio);
  protected readonly seccion = signal<Seccion>('resultados');

  protected readonly porcentajes = computed(() => {
    const p = this.panel.panel();
    const r: Record<string, number> = {};
    if (p) for (const f of filasResultado(p.asturias, p.candidaturas)) r[f.siglas] = f.pct;
    return r;
  });

  constructor() {
    // El panel solo está en marcha con sesión; al cerrarla (salir o 401) se corta el flujo en directo.
    effect(() => {
      const activa = this.sesion.activa();
      untracked(() => (activa ? this.panel.iniciar() : this.panel.detener()));
    });
  }
}
