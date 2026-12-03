import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';

export const MIN_PASSWORD = 8;

/** Validación de la clave nueva; devuelve el motivo o '' si es válida. */
export function validarClaveNueva(actual: string, nueva: string, repetida: string): string {
  if (!actual) return 'Escribe tu clave actual.';
  if (nueva.length < MIN_PASSWORD) return `La clave nueva debe tener al menos ${MIN_PASSWORD} caracteres.`;
  if (nueva === actual) return 'La clave nueva debe ser distinta de la actual.';
  if (nueva !== repetida) return 'Las dos claves nuevas no coinciden.';
  return '';
}

@Component({
  selector: 'app-cambiar-password',
  template: `
    <h1>Cambia tu contraseña</h1>
    <p class="suave">Has entrado con una clave temporal. Elige una nueva para continuar.</p>
    <form (submit)="guardar($event)">
      @if (pedirActual()) {
        <label for="actual">Clave actual (la temporal)</label>
        <input id="actual" name="actual" type="password" autocomplete="current-password" [value]="actual()"
               (input)="actual.set($any($event.target).value)" />
      }
      <label for="nueva">Clave nueva (mínimo 8 caracteres)</label>
      <input id="nueva" name="nueva" type="password" autocomplete="new-password" [value]="nueva()"
             (input)="nueva.set($any($event.target).value)" />
      <label for="repetida">Repite la clave nueva</label>
      <input id="repetida" name="repetida" type="password" autocomplete="new-password" [value]="repetida()"
             (input)="repetida.set($any($event.target).value)" />
      @if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      }
      <button class="boton" type="submit" [disabled]="trabajando()">{{ trabajando() ? 'Guardando...' : 'Guardar y continuar' }}</button>
    </form>
    <button class="boton secundario" type="button" (click)="salir()">Salir</button>
  `,
})
export class CambiarPassword {
  private readonly api = inject(ApiServidor);
  private readonly router = inject(Router);
  private readonly sesion = inject(Sesion);

  /** Si se recuerda la clave con la que se entró (solo en memoria), no se vuelve a pedir. */
  protected readonly actual = signal(this.sesion.claveActual());
  protected readonly pedirActual = computed(() => !this.sesion.claveActual());
  protected readonly nueva = signal('');
  protected readonly repetida = signal('');
  protected readonly error = signal('');
  protected readonly trabajando = signal(false);

  protected async guardar(ev: Event): Promise<void> {
    ev.preventDefault();
    const motivo = validarClaveNueva(this.actual(), this.nueva(), this.repetida());
    this.error.set(motivo);
    if (motivo) return;
    this.trabajando.set(true);
    try {
      await this.api.cambiarPassword(this.actual(), this.nueva());
      await this.router.navigateByUrl('/mesa');
    } catch (e) {
      if ((e as { estado?: number }).estado === -2) {
        this.sesion.cerrar();
        this.sesion.avisoEntrada.set((e as Error).message);
        await this.router.navigateByUrl('/entrar');
        return;
      }
      this.error.set(e instanceof Error ? e.message : 'No se pudo cambiar la clave.');
    } finally {
      this.trabajando.set(false);
    }
  }

  protected salir(): void {
    this.sesion.cerrar();
    void this.router.navigateByUrl('/entrar');
  }
}
