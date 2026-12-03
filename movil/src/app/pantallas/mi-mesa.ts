import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AVISO_COORDINACION, estaBloqueado, ETIQUETA_TIPO, Envio, horaDeTipo, horaSugerida, Mesa, TIPOS, TIPOS_PARTICIPACION, TipoEnvio } from '../dominio/modelos';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';

@Component({
  selector: 'app-mi-mesa',
  imports: [RouterLink],
  template: `
    <h1>Mi mesa</h1>
    <p class="suave">Hola, {{ sesion.nombre() }}.</p>
    @if (aviso()) {
      <p class="aviso-local" role="status">{{ aviso() }}</p>
    }
    @if (datos(); as d) {
      @for (m of d.mesas; track m.codigo) {
        <section class="tarjeta">
          <h2>Mesa {{ m.codigo }}</h2>
          <p><strong>{{ m.colegio }}</strong></p>
          <p class="suave">
            @if (m.localidad) { {{ m.localidad }} · }{{ m.concejo }}
          </p>
          @if (m.direccion) {
            <p class="suave">{{ m.direccion }}</p>
          }
          <p>Censo: <strong>{{ m.censo }}</strong></p>
          @for (t of tipos; track t) {
            <div class="fila-envio">
              <div>
                <strong>{{ etiqueta[t] }}</strong>@if (bloqueado(m, t)) { <span [title]="avisoCoordinacion"> 🔒</span> }@if (sugerida(m.codigo) === t) { <span class="estado estado-pendiente"> · toca ahora</span> }
                <div [class]="'estado estado-' + estado(m.codigo, t).clase">{{ estado(m.codigo, t).texto }}</div>
                @for (motivo of estado(m.codigo, t).motivos; track motivo) {
                  <div class="error">{{ motivo }}</div>
                }
              </div>
              @if (bloqueado(m, t)) {
                <span class="aviso-local" role="status">Coordinación</span>
                <a class="boton secundario" [routerLink]="ruta(m.codigo, t)">Ver</a>
              } @else if (t === 'ESCRUTINIO_MUNICIPAL' && !tieneMunicipales(m)) {
                <span class="aviso-local" role="status">Sin candidaturas municipales: actualiza.</span>
                <button class="boton" disabled>Enviar</button>
              } @else {
                <a class="boton" [routerLink]="ruta(m.codigo, t)">{{ estado(m.codigo, t).clase === 'sin' ? 'Enviar' : 'Enviar de nuevo' }}</a>
              }
            </div>
          }
        </section>
      } @empty {
        <p>No tienes ninguna mesa asignada.</p>
      }
    } @else if (!cargando()) {
      <p class="error">No hay datos de tu mesa guardados. Conéctate a internet para cargarlos.</p>
    }
    <button class="boton secundario" (click)="cargar()" [disabled]="cargando()">Actualizar</button>
    <button class="boton secundario" (click)="salir()">Salir</button>
    @if (avisoSalir()) {
      <p class="error" role="alert">{{ avisoSalir() }}</p>
    }
  `,
})
export class MiMesa {
  private readonly api = inject(ApiServidor);
  private readonly cola = inject(ColaEnvios);
  private readonly router = inject(Router);
  protected readonly sesion = inject(Sesion);

  protected readonly tipos = TIPOS;
  protected readonly etiqueta = ETIQUETA_TIPO;
  protected readonly avisoCoordinacion = AVISO_COORDINACION;
  protected readonly datos = this.api.mesas;
  protected readonly cargando = signal(false);
  protected readonly aviso = signal('');
  protected readonly avisoSalir = signal('');

  /** Último envío de cada mesa y tipo. */
  private readonly ultimos = computed(() => {
    const m = new Map<string, Envio>();
    for (const e of this.cola.envios()) m.set(`${e.mesa}|${e.tipo}`, e); // están por orden de creación
    return m;
  });

  constructor() {
    void this.cargar();
  }

  protected estado(mesa: string, tipo: TipoEnvio): { clase: string; texto: string; motivos: string[] } {
    const e = this.ultimos().get(`${mesa}|${tipo}`);
    if (!e) return { clase: 'sin', texto: 'Sin enviar', motivos: [] };
    if (e.estado === 'enviado') return { clase: 'enviado', texto: e.version ? `Enviado v${e.version}` : 'Enviado', motivos: [] };
    if (e.estado === 'aceptado') return { clase: 'pendiente', texto: 'Aceptado, procesando', motivos: [] };
    if (e.estado === 'rechazado') return { clase: 'rechazado', texto: 'Rechazado', motivos: e.errores ?? [] };
    return { clase: 'pendiente', texto: 'Pendiente de enviar', motivos: [] };
  }

  /** Participación que toca enviar ahora en esta mesa. */
  protected sugerida(mesa: string): TipoEnvio {
    const enviadas = TIPOS_PARTICIPACION.filter((t) => this.ultimos().has(`${mesa}|${t}`));
    return `PARTICIPACION_${horaSugerida(new Date(), enviadas)}` as TipoEnvio;
  }

  protected bloqueado(m: Mesa, t: TipoEnvio): boolean {
    return estaBloqueado(m, t);
  }

  protected tieneMunicipales(m: Mesa): boolean {
    return (m.candidaturasMunicipales?.length ?? 0) > 0;
  }

  protected ruta(mesa: string, tipo: TipoEnvio): string[] {
    if (tipo === 'ESCRUTINIO') return ['/mesa', mesa, 'escrutinio'];
    if (tipo === 'ESCRUTINIO_MUNICIPAL') return ['/mesa', mesa, 'escrutinio-municipal'];
    return ['/mesa', mesa, 'participacion', String(horaDeTipo(tipo))];
  }

  protected async cargar(): Promise<void> {
    this.cargando.set(true);
    this.aviso.set('');
    try {
      await this.api.misMesas();
    } catch (e) {
      const estado = (e as { estado?: number }).estado;
      if (estado === 401) {
        this.sesion.marcarCaducada();
      } else if (this.datos()) {
        this.aviso.set('Sin conexión: se muestran los últimos datos guardados.');
      }
    } finally {
      this.cargando.set(false);
    }
  }

  protected salir(): void {
    const n = this.cola.pendientes().length;
    if (n > 0) {
      this.avisoSalir.set(`Tienes ${n} envío(s) pendientes. No salgas hasta que se envíen.`);
      return;
    }
    this.sesion.cerrar();
    void this.router.navigateByUrl('/entrar');
  }
}
