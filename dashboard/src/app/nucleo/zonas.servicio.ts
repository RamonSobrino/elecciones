import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import { ConcejoResumen } from './usuarios';
import { ConcejoSinZona, Zona, ordenarZonas, sinZona } from './zonas';

const base = () => `${environment.urlApi}/coordinacion/zonas`;

/** Zonas y sus concejos y coordinadores. Todas las escrituras son solo de coordinación central. */
@Injectable({ providedIn: 'root' })
export class ZonasServicio {
  private readonly http = inject(HttpClient);

  readonly zonas = signal<Zona[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  /** Se ha cargado alguna vez (para no pedirlas cada vez que se abre una pantalla). */
  readonly cargada = signal(false);
  /** Concejos sin zona. */
  readonly sinZona = signal<ConcejoSinZona[]>([]);

  async cargar(): Promise<void> {
    this.cargando.set(true);
    this.error.set(null);
    try {
      const z = await firstValueFrom(this.http.get<Zona[]>(base()));
      this.zonas.set(ordenarZonas(z.map(normalizar)));
      this.cargada.set(true);
    } catch (e) {
      this.error.set(mensajeDeError(e).replace('guardar', 'cargar'));
    } finally {
      this.cargando.set(false);
    }
  }

  /** Concejos que no están en ninguna zona (`GET /coordinacion/concejos`, que sí trae el id). */
  async cargarSinZona(): Promise<void> {
    try {
      const c = await firstValueFrom(this.http.get<ConcejoResumen[]>(`${environment.urlApi}/coordinacion/concejos`));
      this.sinZona.set(sinZona(c));
    } catch {
      // Sin esta lista solo se pierde poder mover concejos sin zona; el error de las zonas ya se muestra.
    }
  }

  async cargarSiHaceFalta(): Promise<void> {
    if (!this.cargada() && !this.cargando()) await this.cargar();
  }

  /** Cada operación recarga la lista y lanza el HttpErrorResponse si falla (usar mensajeDeError). */
  async crear(codigo: string, nombre: string): Promise<void> {
    await firstValueFrom(this.http.post(base(), { codigo: codigo.trim(), nombre: nombre.trim() }));
    await this.cargar();
  }

  async renombrar(z: Zona, nombre: string): Promise<void> {
    await firstValueFrom(this.http.put(`${base()}/${z.id}`, { nombre: nombre.trim(), orden: z.orden }));
    await this.cargar();
  }

  async borrar(id: number): Promise<void> {
    await firstValueFrom(this.http.delete(`${base()}/${id}`));
    await this.cargar();
  }

  /** Mueve concejos (por id) a la zona; el servidor los quita de la anterior. */
  async moverConcejos(zonaId: number, concejos: number[]): Promise<void> {
    await firstValueFrom(this.http.put(`${base()}/${zonaId}/concejos`, { concejos }));
    await this.cargar();
  }

  async restablecer(): Promise<void> {
    await firstValueFrom(this.http.post(`${base()}/restablecer`, {}));
    await this.cargar();
  }
}

function normalizar(z: Zona): Zona {
  return { ...z, concejos: z.concejos ?? [], coordinadores: z.coordinadores ?? [], mesas: z.mesas ?? 0, orden: z.orden ?? 0 };
}
