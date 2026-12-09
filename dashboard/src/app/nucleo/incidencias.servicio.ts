import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import { Documento } from './documentos';
import {
  FILTROS_INCIDENCIAS_VACIOS,
  FiltrosIncidencias,
  Incidencia,
  paramsIncidencias,
  validarCambio,
} from './incidencias';

const base = () => `${environment.urlApi}/coordinacion`;

/** Lista de incidencias en directo, cambios de estado y fotos adjuntas (documentos de tipo INCIDENCIA). */
@Injectable({ providedIn: 'root' })
export class IncidenciasServicio {
  private readonly http = inject(HttpClient);

  readonly filtros = signal<FiltrosIncidencias>({ ...FILTROS_INCIDENCIAS_VACIOS });
  readonly lista = signal<Incidencia[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  /** Abiertas de gravedad alta en el ámbito (independiente de los filtros de la lista). */
  readonly altasAbiertas = signal(0);
  readonly hayAltas = computed(() => this.altasAbiertas() > 0);

  private peticion = 0;

  filtrar(cambios: Partial<FiltrosIncidencias>): void {
    this.filtros.update((f) => ({ ...f, ...cambios }));
    void this.cargar();
  }

  /** Recarga la lista (con los filtros actuales) y el aviso de altas. Si llega otra petición, descarta la anterior. */
  async cargar(): Promise<void> {
    const id = ++this.peticion;
    this.cargando.set(true);
    try {
      const [lista, altas] = await Promise.all([
        firstValueFrom(this.http.get<Incidencia[]>(`${base()}/incidencias`, { params: paramsIncidencias(this.filtros()) })),
        firstValueFrom(this.http.get<Incidencia[]>(`${base()}/incidencias`, { params: { estado: 'ABIERTA', gravedad: 'ALTA' } })),
      ]);
      if (id !== this.peticion) return;
      this.lista.set(lista);
      this.altasAbiertas.set(altas.length);
      this.error.set(null);
    } catch (e) {
      if (id !== this.peticion) return;
      this.error.set(mensajeDeError(e).replace('guardar', 'cargar'));
    } finally {
      if (id === this.peticion) this.cargando.set(false);
    }
  }

  /** Cambia el estado con una nota; devuelve el error (texto) o null si fue bien. */
  async cambiarEstado(id: number, estado: string, nota: string): Promise<string | null> {
    const invalido = validarCambio(estado, nota);
    if (invalido) return invalido;
    try {
      await firstValueFrom(this.http.put(`${base()}/incidencias/${id}`, { estado, nota: nota.trim() || null }));
    } catch (e) {
      return mensajeDeError(e);
    }
    await this.cargar();
    return null;
  }

  /** Fotos de una incidencia: documentos de tipo INCIDENCIA de su mesa que apuntan a ella (por uuid si se conoce). */
  async fotos(i: Incidencia): Promise<Documento[]> {
    const r = await firstValueFrom(
      this.http.get<{ elementos?: Documento[] }>(`${base()}/documentos`, {
        params: { tipo: 'INCIDENCIA', mesa: i.mesa, pagina: '0', tamano: '100' },
      }),
    );
    const todos = r.elementos ?? [];
    return i.uuidCliente ? todos.filter((d) => d.incidencia === i.uuidCliente) : todos;
  }
}
