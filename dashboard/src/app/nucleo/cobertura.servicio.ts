import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import { MesaCobertura, ordenarCobertura } from './jornada';

/** Mesas en rojo y ámbar con teléfonos (`GET /coordinacion/cobertura`). */
@Injectable({ providedIn: 'root' })
export class CoberturaServicio {
  private readonly http = inject(HttpClient);

  readonly mesas = signal<MesaCobertura[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);

  private peticion = 0;

  async cargar(): Promise<void> {
    const id = ++this.peticion;
    this.cargando.set(true);
    const url = `${environment.urlApi}/coordinacion/cobertura`;
    try {
      const [rojas, ambar] = await Promise.all([
        firstValueFrom(this.http.get<MesaCobertura[]>(url, { params: { estado: 'ROJO' } })),
        firstValueFrom(this.http.get<MesaCobertura[]>(url, { params: { estado: 'AMBAR' } })),
      ]);
      if (id !== this.peticion) return;
      this.mesas.set(ordenarCobertura([...rojas, ...ambar]));
      this.error.set(null);
    } catch (e) {
      if (id !== this.peticion) return;
      this.error.set(mensajeDeError(e).replace('guardar', 'cargar'));
    } finally {
      if (id === this.peticion) this.cargando.set(false);
    }
  }
}
