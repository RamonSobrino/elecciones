import { Injectable, computed, signal } from '@angular/core';
import { Perfil, ZonaRef } from '../modelo';

interface SesionGuardada {
  token: string;
  nombre: string;
  /** Perfil del login; ausente en servidores antiguos (se trata como coordinación central). */
  perfil?: Perfil;
  zonas?: ZonaRef[];
}

const CLAVE = 'dashboard.sesion';

/** Texto de la cabecera según el perfil: «Coordinación central» o «Coordinación de zona: A, B». */
export function textoAmbito(perfil: Perfil | undefined, zonas: ZonaRef[] | undefined): string {
  if (perfil !== 'COORDINADOR_ZONA') return 'Coordinación central';
  const nombres = (zonas ?? []).map((z) => z.nombre);
  return nombres.length ? `Coordinación de zona: ${nombres.join(', ')}` : 'Coordinación de zona';
}

/** Sesión de coordinación. El token vive en sessionStorage: se pierde al cerrar la pestaña. */
@Injectable({ providedIn: 'root' })
export class Sesion {
  private readonly datos = signal<SesionGuardada | null>(this.leer());

  readonly nombre = computed(() => this.datos()?.nombre ?? '');
  readonly activa = computed(() => this.datos() !== null);
  readonly perfil = computed<Perfil>(() => (this.datos()?.perfil === 'COORDINADOR_ZONA' ? 'COORDINADOR_ZONA' : 'COORDINACION'));
  readonly zonas = computed<ZonaRef[]>(() => this.datos()?.zonas ?? []);
  /** Coordinación central: ve toda Asturias y gestiona zonas. */
  readonly esCentral = computed(() => this.perfil() === 'COORDINACION');
  readonly ambito = computed(() => textoAmbito(this.datos()?.perfil, this.datos()?.zonas));

  token(): string | null {
    return this.datos()?.token ?? null;
  }

  iniciar(token: string, nombre: string, perfil?: Perfil, zonas?: ZonaRef[]): void {
    const s: SesionGuardada = { token, nombre, perfil, zonas: Array.isArray(zonas) ? zonas : undefined };
    this.datos.set(s);
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(s));
    } catch {
      /* sin almacenamiento: la sesión dura lo que dure la pestaña */
    }
  }

  cerrar(): void {
    this.datos.set(null);
    try {
      sessionStorage.removeItem(CLAVE);
    } catch {
      /* nada */
    }
  }

  private leer(): SesionGuardada | null {
    try {
      const s = JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null');
      return s?.token && s?.nombre ? s : null;
    } catch {
      return null;
    }
  }
}
