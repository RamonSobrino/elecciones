import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { mensajeDeError } from './edicion.servicio';
import {
  ConcejoResumen,
  DatosNuevo,
  DatosPersonales,
  MesaAsignable,
  PaginaUsuarios,
  PerfilUsuario,
  TAM_PAGINA,
  Usuario,
  UsuarioConClave,
  cuerpoDatos,
} from './usuarios';

export interface FiltrosUsuarios {
  q: string;
  perfil: '' | Exclude<PerfilUsuario, 'COORDINACION'>;
  /** INE del concejo, o vacío. */
  concejo: string;
}

const base = () => `${environment.urlApi}/coordinacion`;

/** Estado y llamadas de la pestaña Usuarios. */
@Injectable({ providedIn: 'root' })
export class UsuariosServicio {
  private readonly http = inject(HttpClient);

  readonly filtros = signal<FiltrosUsuarios>({ q: '', perfil: '', concejo: '' });
  /** Página actual, desde 0. */
  readonly pagina = signal(0);
  readonly resultado = signal<PaginaUsuarios>({ contenido: [], total: 0 });
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly concejos = signal<ConcejoResumen[]>([]);
  readonly totalPaginas = computed(() => Math.max(1, Math.ceil(this.resultado().total / TAM_PAGINA)));

  private peticion = 0;

  /** Cambia los filtros (vuelve a la primera página) y recarga. */
  filtrar(cambios: Partial<FiltrosUsuarios>): void {
    this.filtros.update((f) => ({ ...f, ...cambios }));
    this.pagina.set(0);
    this.cargar();
  }

  irAPagina(n: number): void {
    const p = Math.min(Math.max(0, n), this.totalPaginas() - 1);
    if (p === this.pagina()) return;
    this.pagina.set(p);
    this.cargar();
  }

  cargar(): void {
    const id = ++this.peticion;
    const f = this.filtros();
    const params: Record<string, string> = { page: String(this.pagina()), size: String(TAM_PAGINA) };
    if (f.q.trim()) params['q'] = f.q.trim();
    if (f.perfil) params['perfil'] = f.perfil;
    if (f.concejo) params['concejo'] = f.concejo;
    this.cargando.set(true);
    this.error.set(null);
    this.http.get<PaginaUsuarios>(`${base()}/usuarios`, { params }).subscribe({
      next: (r) => {
        if (id !== this.peticion) return;
        this.resultado.set(r);
        this.cargando.set(false);
      },
      error: (e) => {
        if (id !== this.peticion) return;
        this.cargando.set(false);
        this.error.set(mensajeDeError(e));
      },
    });
  }

  async cargarConcejos(): Promise<void> {
    if (this.concejos().length) return;
    try {
      this.concejos.set(await firstValueFrom(this.http.get<ConcejoResumen[]>(`${base()}/concejos`)));
    } catch (e) {
      this.error.set(mensajeDeError(e));
    }
  }

  mesasDeConcejo(ine: string): Promise<MesaAsignable[]> {
    return firstValueFrom(this.http.get<MesaAsignable[]>(`${base()}/mesas`, { params: { concejo: ine } }));
  }

  /** Cada operación devuelve el resultado o lanza el HttpErrorResponse (usar mensajeDeError). */
  async crear(d: DatosNuevo): Promise<UsuarioConClave> {
    const r = await firstValueFrom(
      this.http.post<UsuarioConClave>(`${base()}/usuarios`, { usuario: d.usuario.trim(), perfil: d.perfil, ...cuerpoDatos(d) }),
    );
    this.cargar();
    return r;
  }

  async guardarDatos(id: number, d: DatosPersonales, activo: boolean): Promise<Usuario> {
    const u = await firstValueFrom(this.http.put<Usuario>(`${base()}/usuarios/${id}`, { ...cuerpoDatos(d), activo }));
    this.reemplazar(u);
    return u;
  }

  /** Asigna la mesa del interventor (sustituye la anterior); `null` la quita. */
  async asignarMesa(id: number, mesa: string | null): Promise<Usuario> {
    const u = await firstValueFrom(this.http.put<Usuario>(`${base()}/usuarios/${id}/mesa`, { mesa }));
    this.reemplazar(u);
    return u;
  }

  async guardarConcejos(id: number, concejos: string[]): Promise<Usuario> {
    const u = await firstValueFrom(this.http.put<Usuario>(`${base()}/usuarios/${id}/concejos`, { concejos }));
    this.reemplazar(u);
    return u;
  }

  /** Asigna las zonas de un coordinador de zona (solo coordinación central). */
  async guardarZonas(id: number, zonas: number[]): Promise<Usuario> {
    const u = await firstValueFrom(this.http.put<Usuario>(`${base()}/usuarios/${id}/zonas`, { zonas }));
    this.reemplazar(u);
    return u;
  }

  /** Genera una clave temporal nueva; solo se devuelve aquí. */
  async reenviarPassword(id: number): Promise<string> {
    const r = await firstValueFrom(this.http.post<{ passwordTemporal: string }>(`${base()}/usuarios/${id}/reenviar-password`, {}));
    // La lista pasa a mostrar "debe cambiar contraseña".
    this.resultado.update((p) => ({ ...p, contenido: p.contenido.map((x) => (x.id === id ? { ...x, debeCambiarPassword: true } : x)) }));
    return r.passwordTemporal;
  }

  /** Sustituye la fila en la lista visible sin volver a pedirla. */
  private reemplazar(u: Usuario): void {
    this.resultado.update((p) => ({ ...p, contenido: p.contenido.map((x) => (x.id === u.id ? u : x)) }));
  }
}
