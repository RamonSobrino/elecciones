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
}

@Component({
  selector: 'app-entrada',
  imports: [FormsModule],
  template: `
    <main class="entrada">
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
    </main>
  `,
})
export class Entrada {
  private readonly http = inject(HttpClient);
  private readonly sesion = inject(Sesion);

  protected usuario = '';
  protected clave = '';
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
}
