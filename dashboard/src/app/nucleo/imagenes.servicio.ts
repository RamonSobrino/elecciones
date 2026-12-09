import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { CONCURRENCIA_IMAGENES } from './actas.servicio';

/**
 * Imágenes de documentos para la cuadrícula, el visor y las incidencias: se descargan con fetch autenticado
 * (interceptor, cabecera Authorization) como blob y se enseñan con una URL de objeto, igual que el visor de actas.
 * Máximo `CONCURRENCIA_IMAGENES` peticiones a la vez; cada id se pide una sola vez.
 */
@Injectable({ providedIn: 'root' })
export class ImagenesServicio {
  private readonly http = inject(HttpClient);

  readonly urls = signal<Readonly<Record<number, string>>>({});
  readonly fallidas = signal<ReadonlySet<number>>(new Set());

  private generacion = 0;
  private activas = 0;
  private cola: (() => void)[] = [];
  private readonly pedidas = new Set<number>();

  /** Pide la imagen si no se ha pedido ya. */
  pedir(id: number): void {
    if (this.pedidas.has(id)) return;
    this.pedidas.add(id);
    const gen = this.generacion;
    this.cola.push(() => void this.descargar(id, gen));
    this.avanzar();
  }

  /** Quita de la cola las imágenes aún no iniciadas (p. ej. al cambiar de página) y libera todas las URL. */
  liberar(): void {
    this.generacion++;
    this.cola = [];
    this.activas = 0;
    this.pedidas.clear();
    for (const u of Object.values(this.urls())) URL.revokeObjectURL(u);
    this.urls.set({});
    this.fallidas.set(new Set());
  }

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
      const blob = await firstValueFrom(this.http.get(`${environment.urlApi}/coordinacion/actas/${id}/imagen`, { responseType: 'blob' }));
      const url = URL.createObjectURL(blob);
      if (gen !== this.generacion) {
        URL.revokeObjectURL(url);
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
