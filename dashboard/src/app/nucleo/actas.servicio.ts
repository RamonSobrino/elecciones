import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { Acta } from './actas';
import { mensajeDeError } from './edicion.servicio';

/** Peticiones de imagen simultáneas como máximo. */
export const CONCURRENCIA_IMAGENES = 3;

export interface SolicitudActas {
  codigo: string;
  concejo: string;
  colegio: string;
  localidad?: string | null;
}

const base = () => `${environment.urlApi}/coordinacion/actas`;

/** Visor de las fotos de las actas de una mesa: lista y imágenes (blob con Authorization, con límite de concurrencia). */
@Injectable({ providedIn: 'root' })
export class ActasServicio {
  private readonly http = inject(HttpClient);

  readonly solicitud = signal<SolicitudActas | null>(null);
  readonly actas = signal<Acta[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  /** Blob URL por id de foto, cuando ya está descargada. */
  readonly urls = signal<Readonly<Record<number, string>>>({});
  /** Fotos cuya descarga falló. */
  readonly fallidas = signal<ReadonlySet<number>>(new Set());

  private generacion = 0;
  private activas = 0;
  private cola: (() => void)[] = [];
  private readonly pedidas = new Set<number>();

  abrir(s: SolicitudActas): void {
    this.cerrar();
    this.solicitud.set(s);
    void this.cargarLista(s.codigo);
  }

  cerrar(): void {
    this.generacion++;
    this.cola = [];
    this.activas = 0;
    this.pedidas.clear();
    for (const u of Object.values(this.urls())) URL.revokeObjectURL(u);
    this.urls.set({});
    this.fallidas.set(new Set());
    this.actas.set([]);
    this.error.set(null);
    this.cargando.set(false);
    this.solicitud.set(null);
  }

  /** Descarga la lista y encola las miniaturas. */
  async cargarLista(codigo: string): Promise<void> {
    const gen = this.generacion;
    this.cargando.set(true);
    this.error.set(null);
    try {
      const lista = await firstValueFrom(this.http.get<Acta[]>(base(), { params: { mesa: codigo } }));
      if (gen !== this.generacion) return;
      this.actas.set(lista);
      for (const a of lista) this.pedir(a.id);
    } catch (e) {
      if (gen !== this.generacion) return;
      this.error.set(mensajeDeError(e).replace('guardar', 'cargar'));
    } finally {
      if (gen === this.generacion) this.cargando.set(false);
    }
  }

  /** Pide la imagen (una sola vez por id) respetando la concurrencia máxima. */
  pedir(id: number): void {
    if (this.pedidas.has(id)) return;
    this.pedidas.add(id);
    const gen = this.generacion;
    this.cola.push(() => void this.descargar(id, gen));
    this.avanzar();
  }

  /** Reintenta una foto fallida. */
  reintentar(id: number): void {
    this.fallidas.update((s) => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    this.pedidas.delete(id);
    this.pedir(id);
  }

  private avanzar(): void {
    while (this.activas < CONCURRENCIA_IMAGENES && this.cola.length) {
      this.activas++;
      this.cola.shift()!();
    }
  }

  private async descargar(id: number, gen: number): Promise<void> {
    try {
      const blob = await firstValueFrom(this.http.get(`${base()}/${id}/imagen`, { responseType: 'blob' }));
      const url = URL.createObjectURL(blob);
      if (gen !== this.generacion) {
        URL.revokeObjectURL(url); // se cerró el visor mientras llegaba
        return;
      }
      this.urls.update((u) => ({ ...u, [id]: url }));
    } catch {
      if (gen === this.generacion) this.fallidas.update((s) => new Set(s).add(id));
    } finally {
      if (gen === this.generacion) {
        this.activas--;
        this.avanzar();
      }
    }
  }
}
