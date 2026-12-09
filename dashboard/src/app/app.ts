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
import { Documentos } from './pantallas/documentos';
import { Incidencias } from './pantallas/incidencias';
import { Jornada } from './pantallas/jornada';
import { ResumenZona } from './pantallas/resumen-zona';
import { ZonasPantalla } from './pantallas/zonas';
import { resumenIncidencias } from './nucleo/jornada';
import { Resultados } from './pantallas/resultados';
import { Tarjetas } from './pantallas/tarjetas';

type Seccion = 'jornada' | 'resultados' | 'mesas' | 'ayuntamientos' | 'pendientes' | 'incidencias' | 'documentos' | 'zonas' | 'usuarios';

@Component({
  selector: 'app-root',
  imports: [Entrada, Cabecera, Hemiciclo, Tarjetas, Resultados, Arbol, Ayuntamientos, Pendientes, Usuarios, Edicion, ActasVisor, Jornada, Incidencias, Documentos, ZonasPantalla, ResumenZona],
  template: `
    @if (!sesion.activa()) {
      <app-entrada />
    } @else {
      <app-cabecera (salir)="sesion.cerrar()" />
      <nav class="pestanas" role="tablist">
        @for (t of pestanas(); track t.id) {
          <button type="button" role="tab" [attr.aria-selected]="seccion() === t.id" [class.activa]="seccion() === t.id" (click)="seccion.set(t.id)">{{ t.texto }}</button>
        }
      </nav>
      <main class="contenido">
        @if (panel.errorCarga()) {
          <p class="aviso" role="alert">{{ panel.errorCarga() }}</p>
        }
        @if (seccion() === 'usuarios') {
          <app-usuarios />
        } @else if (seccion() === 'incidencias') {
          <app-incidencias />
        } @else if (seccion() === 'documentos') {
          <app-documentos />
        } @else if (seccion() === 'zonas' && sesion.esCentral()) {
          <app-zonas />
        } @else if (panel.panel(); as p) {
          @switch (seccion()) {
            @case ('jornada') {
              <app-jornada />
            }
            @case ('resultados') {
              @if (p.resultados === null) {
                <app-resumen-zona [asturias]="p.asturias" [circunscripciones]="p.circunscripciones" />
              } @else {
                <div class="rejilla-principal">
                  <app-hemiciclo [candidaturas]="p.candidaturas" [escanosPorSiglas]="p.asturias.escanos" [porcentajes]="porcentajes()" />
                  <app-resultados [asturias]="p.asturias" [candidaturas]="p.candidaturas" />
                </div>
                <app-tarjetas [circunscripciones]="p.circunscripciones" [candidaturas]="p.candidaturas" />
              }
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
  protected readonly seccion = signal<Seccion>('jornada');

  /** Pestañas visibles: Zonas solo para coordinación central; Incidencias lleva el número de abiertas. */
  protected readonly pestanas = computed<{ id: Seccion; texto: string }[]>(() => {
    const abiertas = resumenIncidencias(this.panel.panel()?.asturias.incidencias).sinResolver;
    const todas: { id: Seccion; texto: string }[] = [
      { id: 'jornada', texto: 'Jornada' },
      { id: 'resultados', texto: 'Resultados' },
      { id: 'mesas', texto: 'Mesas' },
      { id: 'ayuntamientos', texto: 'Ayuntamientos' },
      { id: 'pendientes', texto: 'Pendientes' },
      { id: 'incidencias', texto: abiertas > 0 ? `Incidencias (${abiertas})` : 'Incidencias' },
      { id: 'documentos', texto: 'Documentos' },
      { id: 'zonas', texto: 'Zonas' },
      { id: 'usuarios', texto: 'Usuarios' },
    ];
    return this.sesion.esCentral() ? todas : todas.filter((t) => t.id !== 'zonas');
  });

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
