import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AVISO_COORDINACION, ETIQUETA_PERFIL, estaBloqueado, ETIQUETA_TIPO, Envio, horaDeTipo, horaSugerida, Mesa, TIPOS, TIPOS_PARTICIPACION, TipoEnvio } from '../dominio/modelos';
import { ColaEnvios } from '../envios/cola-envios';
import { ColaOperaciones } from '../jornada/cola-operaciones';
import { OtrosDocumentos } from '../jornada/otros-documentos';
import { TarjetaConstitucion } from '../jornada/tarjeta-constitucion';
import { TarjetaIncidencias } from '../jornada/tarjeta-incidencias';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';

@Component({
  selector: 'app-mi-mesa',
  imports: [RouterLink, TarjetaConstitucion, TarjetaIncidencias, OtrosDocumentos],
  template: `
    @if (codigoElegido) {
      <a class="volver" [routerLink]="volverA()">&larr; {{ concejoVolver() || 'Concejos' }}</a>
    }
    <h1>{{ codigoElegido ? 'Mesa ' + codigoElegido : 'Mi mesa' }}</h1>
    <p class="suave">Hola, {{ sesion.nombre() }} · {{ perfilEtiqueta() }}.</p>
    @if (aviso()) {
      <p class="aviso-local" role="status">{{ aviso() }}</p>
    }
    @if (datos(); as d) {
      @for (m of mesas(); track m.codigo) {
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
        <app-tarjeta-constitucion [mesa]="m" />
        <app-tarjeta-incidencias [mesa]="m" />
        <app-otros-documentos [mesa]="m" />
      } @empty {
        @if (codigoElegido) {
          <p>Esta mesa no está en tus datos. Actualiza.</p>
        } @else {
          <section class="tarjeta sin-mesa" role="status">
            <h2>Aún no tienes mesa asignada</h2>
            <p>Aún no tienes mesa asignada. Contacta con coordinación.</p>
            <p class="suave">Cuando te la asignen, pulsa «Actualizar».</p>
          </section>
        }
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
  private readonly operaciones = inject(ColaOperaciones);
  private readonly router = inject(Router);
  private readonly activada = inject(ActivatedRoute);
  protected readonly sesion = inject(Sesion);

  protected readonly tipos = TIPOS;
  protected readonly etiqueta = ETIQUETA_TIPO;
  protected readonly avisoCoordinacion = AVISO_COORDINACION;
  protected readonly datos = this.api.mesas;
  /** Mesa concreta (apoderado); sin ella, todas las del usuario (interventor). */
  protected readonly codigoElegido = this.activada.snapshot.paramMap.get('codigo') ?? '';
  protected readonly mesas = computed<Mesa[]>(() => {
    const todas = this.datos()?.mesas ?? [];
    // Un interventor tiene como mucho una mesa.
    return this.codigoElegido ? todas.filter((m) => m.codigo === this.codigoElegido) : todas.slice(0, 1);
  });
  protected readonly perfilEtiqueta = computed(() => ETIQUETA_PERFIL[this.sesion.perfil()]);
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

  protected volverA(): string[] {
    const ine = this.datos()?.concejos?.find((c) => c.nombre === this.mesas()[0]?.concejo)?.ine;
    return ine ? ['/concejos', ine] : ['/concejos'];
  }

  protected concejoVolver(): string {
    return this.mesas()[0]?.concejo ?? '';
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
    const n = this.cola.pendientes().length + this.operaciones.pendientes().length;
    if (n > 0) {
      this.avisoSalir.set(`Tienes ${n} envío(s) pendientes (datos, constitución o incidencias). No salgas hasta que se envíen.`);
      return;
    }
    this.sesion.cerrar();
    void this.router.navigateByUrl('/entrar');
  }
}
