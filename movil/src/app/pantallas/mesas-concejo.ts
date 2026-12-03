import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { chipsDeMesa, filtrarMesas, mismoConcejo, ultimosPorMesa } from '../dominio/estado-mesa';
import { Mesa } from '../dominio/modelos';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';

/** Mesas de un concejo del apoderado, con buscador y lo enviado ya de cada una. */
@Component({
  selector: 'app-mesas-concejo',
  imports: [RouterLink],
  template: `
    <a class="volver" routerLink="/concejos">&larr; Concejos</a>
    <h1>{{ nombre() || 'Concejo' }}</h1>
    <label for="buscar">Buscar mesa (código, local o localidad)</label>
    <input id="buscar" type="search" autocomplete="off" placeholder="Ej. 001, colegio, Lugones" [value]="consulta()"
           (input)="consulta.set($any($event.target).value)" />
    <p class="suave" role="status">{{ filtradas().length }} de {{ delConcejo().length }} mesas</p>
    <ul class="lista-mesas">
      @for (f of filas(); track f.mesa.codigo) {
        <li>
          <a class="fila-mesa" [routerLink]="['/mesa', f.mesa.codigo]">
            <span class="cab-mesa"><strong>Mesa {{ f.mesa.codigo }}</strong><span class="suave"> · censo {{ f.mesa.censo }}</span></span>
            <span class="local">{{ f.mesa.colegio }}@if (f.mesa.localidad) { · {{ f.mesa.localidad }} }</span>
            <span class="chips">
              @for (c of f.chips; track c.tipo) {
                <span [class]="'chip chip-' + c.clase" [title]="c.tipo">{{ c.corto }}@if (c.clase === 'bloqueado') { 🔒 }</span>
              }
            </span>
          </a>
        </li>
      } @empty {
        <li class="suave">Ninguna mesa coincide con la búsqueda.</li>
      }
    </ul>
  `,
})
export class MesasConcejo {
  private readonly api = inject(ApiServidor);
  private readonly cola = inject(ColaEnvios);
  private readonly ine = inject(ActivatedRoute).snapshot.paramMap.get('ine') ?? '';

  protected readonly consulta = signal('');

  protected readonly nombre = computed(() => this.api.mesas()?.concejos?.find((c) => c.ine === this.ine)?.nombre ?? '');
  protected readonly delConcejo = computed<Mesa[]>(() => {
    const n = this.nombre();
    return n ? (this.api.mesas()?.mesas ?? []).filter((m) => mismoConcejo(m.concejo, n)) : [];
  });
  protected readonly filtradas = computed(() => filtrarMesas(this.delConcejo(), this.consulta()));
  private readonly ultimos = computed(() => ultimosPorMesa(this.cola.envios()));
  protected readonly filas = computed(() => {
    const u = this.ultimos();
    return this.filtradas().map((mesa) => ({ mesa, chips: chipsDeMesa(mesa, u.get(mesa.codigo)) }));
  });
}
