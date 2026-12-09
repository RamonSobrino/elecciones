import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import {
  Documento,
  FILTROS_DOCUMENTOS_VACIOS,
  FiltrosDocumentos,
  PaginaDocumentos,
  TAM_DOCUMENTOS,
  paramsDocumentos,
} from './documentos';
import { ImagenesServicio } from './imagenes.servicio';

/** Cuadrícula paginada de documentos (`GET /coordinacion/documentos`) con sus miniaturas. */
@Injectable({ providedIn: 'root' })
export class DocumentosServicio {
  private readonly http = inject(HttpClient);
  private readonly imagenes = inject(ImagenesServicio);

  readonly filtros = signal<FiltrosDocumentos>({ ...FILTROS_DOCUMENTOS_VACIOS });
  /** Página actual, desde 0. */
  readonly pagina = signal(0);
  readonly total = signal(0);
  readonly elementos = signal<Documento[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.total() / TAM_DOCUMENTOS)));

  private peticion = 0;

  filtrar(cambios: Partial<FiltrosDocumentos>): void {
    this.filtros.update((f) => ({ ...f, ...cambios }));
    this.pagina.set(0);
    void this.cargar();
  }

  irAPagina(n: number): void {
    const p = Math.min(Math.max(0, n), this.totalPaginas() - 1);
    if (p === this.pagina()) return;
    this.pagina.set(p);
    void this.cargar();
  }

  async cargar(): Promise<void> {
    const id = ++this.peticion;
    this.cargando.set(true);
    try {
      const r = await firstValueFrom(
        this.http.get<PaginaDocumentos>(`${environment.urlApi}/coordinacion/documentos`, {
          params: paramsDocumentos(this.filtros(), this.pagina()),
        }),
      );
      if (id !== this.peticion) return;
      this.imagenes.liberar();
      this.total.set(r.total ?? 0);
      this.elementos.set(r.elementos ?? []);
      for (const d of r.elementos ?? []) this.imagenes.pedir(d.id);
      this.error.set(null);
    } catch (e) {
      if (id !== this.peticion) return;
      this.error.set(mensajeDeError(e).replace('guardar', 'cargar'));
    } finally {
      if (id === this.peticion) this.cargando.set(false);
    }
  }
}
