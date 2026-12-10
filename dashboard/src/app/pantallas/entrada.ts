import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { environment } from '../../environments/environment';
import { Perfil, ZonaRef } from '../modelo';
import { Sesion } from '../nucleo/sesion';

interface RespuestaLogin {
  token: string;
  nombre: string;
  coordinacion: boolean;
  perfil?: Perfil | string;
  zonas?: ZonaRef[];
  debeCambiarPassword?: boolean;
}

export const MIN_PASSWORD = 8;

/** Validación local de la clave nueva; devuelve el motivo o '' si es válida. */
export function validarClaveNueva(temporal: string, nueva: string, repetida: string): string {
  if (nueva.length < MIN_PASSWORD) return `La clave nueva debe tener al menos ${MIN_PASSWORD} caracteres.`;
  if (nueva === temporal) return 'La clave nueva debe ser distinta de la temporal.';
  if (nueva !== repetida) return 'Las dos claves nuevas no coinciden.';
  return '';
}

@Component({
  selector: 'app-entrada',
  imports: [FormsModule],
  template: `
    <main class="entrada">
      @if (paso() === 'cambio') {
        <form class="tarjeta entrada-caja" (ngSubmit)="cambiar()">
          <h1>Cambiar tu contraseña</h1>
          <p class="suave">Has entrado con una clave temporal. Elige una contraseña nueva para continuar.</p>
          <label>
            Clave nueva (mínimo 8 caracteres)
            <input name="nueva" type="password" [(ngModel)]="nueva" autocomplete="new-password" required />
          </label>
          <label>
            Repite la clave nueva
            <input name="repetida" type="password" [(ngModel)]="repetida" autocomplete="new-password" required />
          </label>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
          <button class="boton primario" type="submit" [disabled]="enviando() || !nueva || !repetida">
            {{ enviando() ? 'Guardando…' : 'Guardar y entrar' }}
          </button>
          <button class="boton" type="button" (click)="volver()" [disabled]="enviando()">Volver</button>
        </form>
      } @else {
      <form class="tarjeta entrada-caja" (ngSubmit)="entrar()">
        <h1>Panel de coordinación</h1>
        <p class="suave">Resultados y avance del escrutinio en directo.</p>
        <label>
          Usuario
          <input name="usuario" [(ngModel)]="usuario" autocomplete="username" autocapitalize="none" required />
        </label>
        <label>
          Clave
          <input name="clave" type="password" [(ngModel)]="clave" autocomplete="current-password" required />
        </label>
        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        <button class="boton primario" type="submit" [disabled]="enviando() || !usuario || !clave">
          {{ enviando() ? 'Entrando…' : 'Entrar' }}
        </button>
      </form>
      }
    </main>
  `,
})
export class Entrada {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  protected usuario = '';
  protected clave = '';
  protected nueva = '';
  protected repetida = '';
  protected readonly paso = signal<'entrada' | 'cambio'>('entrada');
  /** Token restringido y clave temporal: solo en memoria, hasta cambiar la clave o volver. */
  private tokenRestringido = '';
  private temporal = '';
  protected readonly enviando = signal(false);
  protected readonly error = signal<string | null>(null);

  protected entrar(): void {
    if (this.enviando()) return;
    this.enviando.set(true);
    this.error.set(null);
    this.http
      .post<RespuestaLogin>(`${environment.urlApi}/auth/login`, { usuario: this.usuario.trim(), password: this.clave })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          if (!r.coordinacion) {
            this.error.set('Este usuario no tiene permiso de coordinación.');
            return;
          }
          if (r.debeCambiarPassword) {
            this.tokenRestringido = r.token;
            this.temporal = this.clave;
            this.clave = '';
            this.nueva = '';
            this.repetida = '';
            this.paso.set('cambio');
            return;
          }
          this.clave = '';
          this.sesion.iniciar(r.token, r.nombre, r.perfil === 'COORDINADOR_ZONA' ? 'COORDINADOR_ZONA' : 'COORDINACION', r.zonas);
        },
        error: (e: unknown) => {
          this.enviando.set(false);
          const estado = e instanceof HttpErrorResponse ? e.status : 0;
          this.error.set(
            estado === 401 || estado === 403
              ? 'Usuario o clave incorrectos.'
              : 'No se pudo conectar con el servidor. Inténtalo de nuevo.',
          );
        },
      });
  }

  protected cambiar(): void {
    if (this.enviando()) return;
    const motivo = validarClaveNueva(this.temporal, this.nueva, this.repetida);
    this.error.set(motivo || null);
    if (motivo) return;
    this.enviando.set(true);
    const nueva = this.nueva;
    this.http
      .post(
        `${environment.urlApi}/auth/cambiar-password`,
        { actual: this.temporal, nueva },
        { headers: { Authorization: `Bearer ${this.tokenRestringido}` } },
      )
      .subscribe({
        next: () => this.reentrar(nueva),
        error: (e: unknown) => {
          this.enviando.set(false);
          const estado = e instanceof HttpErrorResponse ? e.status : 0;
          const msg = e instanceof HttpErrorResponse ? (e.error as { errores?: string[] } | null)?.errores?.[0] : undefined;
          this.error.set(estado === 422 && msg ? msg : 'No se pudo conectar con el servidor. Inténtalo de nuevo.');
        },
      });
  }

  /** Tras cambiar la clave, nuevo login con la clave nueva y sesión normal. */
  private reentrar(nueva: string): void {
    this.http
      .post<RespuestaLogin>(`${environment.urlApi}/auth/login`, { usuario: this.usuario.trim(), password: nueva })
      .subscribe({
        next: (r) => {
          this.enviando.set(false);
          this.olvidar();
          this.paso.set('entrada');
          this.sesion.iniciar(r.token, r.nombre, r.perfil === 'COORDINADOR_ZONA' ? 'COORDINADOR_ZONA' : 'COORDINACION', r.zonas);
        },
        error: () => {
          this.enviando.set(false);
          this.olvidar();
          this.paso.set('entrada');
          this.error.set('Clave cambiada. Entra con la clave nueva.');
        },
      });
  }

  protected volver(): void {
    this.olvidar();
    this.error.set(null);
    this.paso.set('entrada');
  }

  private olvidar(): void {
    this.tokenRestringido = '';
    this.temporal = '';
    this.nueva = '';
    this.repetida = '';
  }
}
