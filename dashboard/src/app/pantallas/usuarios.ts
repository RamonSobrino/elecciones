import { Component, OnDestroy, OnInit, computed, inject, signal } from '@angular/core';
import {
  TAM_PAGINA,
  TEXTO_ESTADO,
  TEXTO_PERFIL,
  Usuario,
  estadoUsuario,
  nombreCompleto,
  paginado,
  detalleMesa,
  resumenAsignacion,
} from '../nucleo/usuarios';
import { Sesion } from '../nucleo/sesion';
import { UsuariosServicio } from '../nucleo/usuarios.servicio';
import { UsuarioFicha } from './usuario-ficha';

/** Pestaña "Usuarios": interventores y apoderados, con búsqueda, filtros y ficha. */
@Component({
  selector: 'app-usuarios',
  imports: [UsuarioFicha],
  template: `
    <section class="tarjeta">
      <div class="herramientas usuarios-filtros">
        <label class="selector busqueda">
          <span class="visualmente-oculto">Buscar usuarios</span>
          <input
            type="search"
            class="busqueda-campo"
            placeholder="Buscar por usuario, nombre, DNI, teléfono o correo"
            autocomplete="off"
            [value]="filtros().q"
            (input)="buscar($any($event.target).value)"
          />
        </label>
        <label class="selector">
          <span>Perfil</span>
          <select [value]="filtros().perfil" (change)="usuarios.filtrar({ perfil: $any($event.target).value })">
            <option value="" [selected]="filtros().perfil === ''">Todos</option>
            <option value="INTERVENTOR" [selected]="filtros().perfil === 'INTERVENTOR'">Interventores</option>
            <option value="APODERADO" [selected]="filtros().perfil === 'APODERADO'">Apoderados</option>
            @if (sesion.esCentral()) {
              <option value="COORDINADOR_ZONA" [selected]="filtros().perfil === 'COORDINADOR_ZONA'">Coordinadores de zona</option>
            }
          </select>
        </label>
        <label class="selector">
          <span>Concejo</span>
          <select [value]="filtros().concejo" (change)="usuarios.filtrar({ concejo: $any($event.target).value })">
            <option value="" [selected]="filtros().concejo === ''">Todos</option>
            @for (c of usuarios.concejos(); track c.ine) {
              <option [value]="c.ine" [selected]="filtros().concejo === c.ine">{{ c.nombre }}</option>
            }
          </select>
        </label>
        <button type="button" class="boton primario nuevo" (click)="nuevo()">+ Nuevo usuario</button>
      </div>

      @if (usuarios.error(); as e) {
        <p class="error" role="alert">{{ e }}</p>
      }

      <p class="suave" role="status" aria-live="polite">
        @if (usuarios.cargando() && !pagina().contenido.length) {
          Cargando usuarios…
        } @else if (!pagina().total) {
          No hay usuarios con estos filtros.
        } @else {
          Mostrando {{ rango().desde }}–{{ rango().hasta }} de {{ pagina().total }} usuarios.
        }
      </p>

      @if (pagina().contenido.length) {
        <div class="tabla-scroll">
          <table class="tabla tabla-usuarios" [class.cargando-tabla]="usuarios.cargando()">
            <caption class="visualmente-oculto">Usuarios de la aplicación móvil</caption>
            <thead>
              <tr>
                <th scope="col">Usuario</th>
                <th scope="col">Nombre</th>
                <th scope="col">Perfil</th>
                <th scope="col">Teléfono</th>
                <th scope="col">Asignación</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (u of pagina().contenido; track u.id) {
                <tr class="fila-usuario" [class.apagada]="!u.activo">
                  <td class="u-usuario">
                    <button type="button" class="enlace-fila" (click)="abrir(u, $event)" [attr.aria-label]="'Abrir la ficha de ' + u.usuario">
                      <span class="codigo">{{ u.usuario }}</span>
                    </button>
                  </td>
                  <td class="u-nombre">{{ nombre(u) }}</td>
                  <td class="u-perfil"><span class="etiqueta perfil" [class.apoderado]="u.perfil !== 'INTERVENTOR'">{{ perfil(u) }}</span></td>
                  <td class="u-tel">{{ u.telefono || '—' }}</td>
                  <td class="u-asig" [class.suave]="sinAsignar(u)">@if (u.perfil === 'INTERVENTOR' && u.mesas[0]; as m) {
                      <span class="edificio">{{ m.colegio }}</span>
                      <small class="suave detalle-mesa">{{ detalle(m) }}</small>
                    } @else {
                      {{ asignacion(u) }}
                    }
                  </td>
                  <td class="u-estado"><span [class]="'chip estado ' + estado(u)">{{ textoEstado(u) }}</span></td>
                </tr>
              }
            </tbody>
          </table>
        </div>

        <nav class="paginador" aria-label="Paginación de usuarios">
          <button type="button" class="boton" (click)="usuarios.irAPagina(usuarios.pagina() - 1)" [disabled]="usuarios.pagina() === 0 || usuarios.cargando()">← Anterior</button>
          <span class="suave">Página {{ usuarios.pagina() + 1 }} de {{ usuarios.totalPaginas() }}</span>
          <button type="button" class="boton" (click)="usuarios.irAPagina(usuarios.pagina() + 1)" [disabled]="usuarios.pagina() + 1 >= usuarios.totalPaginas() || usuarios.cargando()">Siguiente →</button>
        </nav>
      }
    </section>

    @if (ficha(); as f) {
      <app-usuario-ficha [usuario]="f.usuario" [abridor]="f.abridor" (cerrar)="ficha.set(null)" />
    }
  `,
})
export class Usuarios implements OnInit, OnDestroy {
  protected readonly usuarios = inject(UsuariosServicio);
  protected readonly sesion = inject(Sesion);
  protected readonly filtros = this.usuarios.filtros;
  protected readonly pagina = this.usuarios.resultado;
  protected readonly ficha = signal<{ usuario: Usuario | null; abridor: HTMLElement | null } | null>(null);
  protected readonly rango = computed(() => paginado(this.pagina().total, this.usuarios.pagina(), TAM_PAGINA));
  private temporizador: ReturnType<typeof setTimeout> | undefined;

  ngOnInit(): void {
    this.usuarios.cargar();
    void this.usuarios.cargarConcejos();
  }

  ngOnDestroy(): void {
    clearTimeout(this.temporizador);
  }

  /** La búsqueda espera a que se deje de teclear. */
  protected buscar(q: string): void {
    this.usuarios.filtros.update((f) => ({ ...f, q }));
    clearTimeout(this.temporizador);
    this.temporizador = setTimeout(() => this.usuarios.filtrar({}), 300);
  }

  protected nuevo(): void {
    this.ficha.set({ usuario: null, abridor: document.activeElement as HTMLElement | null });
  }

  protected abrir(u: Usuario, ev: Event): void {
    this.ficha.set({ usuario: u, abridor: ev.currentTarget as HTMLElement });
  }

  protected nombre = nombreCompleto;
  protected asignacion = resumenAsignacion;
  protected detalle = detalleMesa;
  protected estado = estadoUsuario;
  protected perfil(u: Usuario): string {
    return TEXTO_PERFIL[u.perfil];
  }
  protected textoEstado(u: Usuario): string {
    return TEXTO_ESTADO[estadoUsuario(u)];
  }
  protected sinAsignar(u: Usuario): boolean {
    if (u.perfil === 'COORDINADOR_ZONA') return !u.zonas?.length;
    return u.perfil === 'APODERADO' ? !u.concejos.length : !u.mesas.length;
  }
}
