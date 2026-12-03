import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AVISO_COORDINACION, datosDeCoordinacion, estaBloqueado, Envio, ETIQUETA_TIPO, horaSugerida, HORAS_PARTICIPACION, Mesa, TipoEnvio, tipoDeHora } from '../dominio/modelos';
import { ValidadorEnvio } from '../dominio/validador-envio';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';
import { parseEntero } from '../nucleo/numeros';

@Component({
  selector: 'app-participacion',
  imports: [RouterLink],
  template: `
    <a class="volver" [routerLink]="volverA()">&larr; {{ sesion.esApoderado() ? 'Mesa ' + codigo : 'Mi mesa' }}</a>
    <h1>{{ titulo() }}</h1>
    @if (mesa(); as m) {
      <p>Mesa {{ m.codigo }} · Censo {{ m.censo }}</p>
      @if (m.colegio) {
        <p class="suave">{{ m.colegio }}@if (m.localidad) { · {{ m.localidad }} }</p>
      }
      @if (!confirmando() || bloqueado()) {
        <div class="horas" role="group" aria-label="Hora de la participación">
          @for (h of horas; track h) {
            <button type="button" class="boton secundario" [class.activa]="hora() === h"
                    [attr.aria-pressed]="hora() === h" (click)="elegirHora(h)">{{ h }} h@if (horaBloqueada(h)) { 🔒 }</button>
          }
        </div>
        @if (bloqueado()) {
          <p class="aviso-local" role="status" id="aviso-coordinacion">{{ avisoCoordinacion }}</p>
          <section class="tarjeta" aria-label="Dato de coordinación">
            <div class="linea"><span>Votantes que han votado</span><strong>{{ datosCoord()?.votantes ?? '—' }}</strong></div>
          </section>
        } @else {
          <label for="votantes">Votantes que han votado</label>
          <input id="votantes" inputmode="numeric" autocomplete="off" [value]="texto()"
                 (input)="texto.set($any($event.target).value)" />
          @for (e of errores(); track e) {
            <p class="error" role="alert">{{ e }}</p>
          }
          @for (a of avisos(); track a) {
            <p class="aviso-local" role="status">{{ a }}</p>
          }
          <button class="boton" (click)="revisar()">Revisar y enviar</button>
        }
      } @else {
        <section class="tarjeta" aria-label="Resumen">
          <h2>Confirma el envío</h2>
          <p>{{ titulo() }} · mesa {{ m.codigo }}</p>
          <p class="grande">{{ votantes() }} votantes</p>
          @for (a of avisos(); track a) {
            <p class="aviso-local" role="status">{{ a }}</p>
          }
        </section>
        <button class="boton" (click)="confirmar()" [disabled]="guardando()">Confirmar y enviar</button>
        <button class="boton secundario" (click)="confirmando.set(false)">Volver y corregir</button>
      }
    } @else {
      <p class="error">No hay datos de la mesa. Vuelve a Mi mesa y actualiza.</p>
    }
  `,
})
export class Participacion {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cola = inject(ColaEnvios);
  private readonly validador = new ValidadorEnvio();

  protected readonly sesion = inject(Sesion);
  protected readonly codigo = this.ruta.snapshot.paramMap.get('codigo') ?? '';
  protected readonly horas = HORAS_PARTICIPACION;
  protected readonly hora = signal<number>(this.horaInicial());
  protected readonly tipo = computed<TipoEnvio>(() => tipoDeHora(this.hora()) ?? 'PARTICIPACION_14');
  protected readonly titulo = computed(() => ETIQUETA_TIPO[this.tipo()]);
  private readonly api = inject(ApiServidor);

  protected volverA(): string[] {
    return this.sesion.esApoderado() ? ['/mesa', this.codigo] : ['/mesa'];
  }

  protected readonly mesa = computed<Mesa | undefined>(() => this.api.mesas()?.mesas.find((m) => m.codigo === this.codigo));
  protected readonly avisoCoordinacion = AVISO_COORDINACION;
  /** Coordinación ya fijó la participación de la hora elegida: solo lectura y sin reenvío. */
  protected readonly bloqueado = computed(() => estaBloqueado(this.mesa(), this.tipo()));
  protected readonly datosCoord = computed(() => datosDeCoordinacion(this.mesa(), this.tipo()));

  protected readonly texto = signal('');
  protected readonly votantes = computed(() => parseEntero(this.texto()));
  protected readonly confirmando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errores = signal<string[]>([]);

  /** Participaciones ya enviadas (o pendientes de enviar) de esta mesa en otras horas. */
  private readonly previas = computed(() => {
    const ultimos = new Map<string, Envio>();
    for (const e of this.cola.envios()) if (e.mesa === this.codigo && e.estado !== 'rechazado') ultimos.set(e.tipo, e);
    return [...ultimos.values()].map((e) => ({ tipo: e.tipo, votantes: e.votantes }));
  });
  protected readonly avisos = computed(() => this.validador.avisos(this.tipo(), this.votantes(), this.previas()));

  /** La hora de la ruta si es válida; si no, la siguiente pendiente según la hora local. */
  private horaInicial(): number {
    const h = Number(this.ruta.snapshot.paramMap.get('hora'));
    if (tipoDeHora(h)) return h;
    const enviadas = this.cola.envios().filter((e) => e.mesa === this.codigo && e.estado !== 'rechazado').map((e) => e.tipo);
    return horaSugerida(new Date(), enviadas);
  }

  constructor() {
    void this.api.refrescar(); // por si coordinación ha fijado el dato desde la última vez
  }

  protected horaBloqueada(h: number): boolean {
    const t = tipoDeHora(h);
    return !!t && estaBloqueado(this.mesa(), t);
  }

  protected elegirHora(h: number): void {
    this.hora.set(h);
    this.errores.set([]);
  }

  protected revisar(): void {
    const m = this.mesa();
    if (!m || this.bloqueado()) return;
    const errores = this.validador.validar({ tipo: this.tipo(), votantes: this.votantes() }, m.censo, []);
    this.errores.set(errores);
    this.confirmando.set(errores.length === 0);
  }

  protected async confirmar(): Promise<void> {
    const votantes = this.votantes();
    if (this.guardando() || votantes === null || this.bloqueado()) return;
    this.guardando.set(true);
    // Primero se guarda en local (no se pierde aunque se cierre la app); el envío sale después.
    await this.cola.encolar({ mesa: this.codigo, tipo: this.tipo(), votantes });
    void this.cola.procesar({ forzar: true });
    await this.router.navigateByUrl('/enviados');
  }
}
