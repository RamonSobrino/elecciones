import { Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { TipoPendiente } from '../modelo';
import {
  FormularioDatos,
  TIPOS_EDICION,
  construirEnvio,
  esEscrutinio,
  fijadoPorCoordinacion,
  precargar,
  validar,
} from '../nucleo/edicion';
import { EdicionServicio, ResultadoEnvio } from '../nucleo/edicion.servicio';
import { formatoNumero } from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

type Fase = 'editando' | 'enviando' | 'resultado';

/** Formulario (en diálogo) con el que coordinación introduce o corrige un dato de una mesa. */
@Component({
  selector: 'app-edicion',
  template: `
    @if (solicitud(); as s) {
      <div class="telon" (click)="cerrarSiLibre()" aria-hidden="true"></div>
      <div class="dialogo" role="dialog" aria-modal="true" aria-labelledby="edicion-titulo" (keydown.escape)="cerrarSiLibre()">
        <header class="dialogo-cabecera">
          <div>
            <h2 id="edicion-titulo">Editar datos de la mesa {{ s.mesa.codigo }}</h2>
            <p class="suave dialogo-sub">
              {{ s.concejo }} · {{ s.mesa.colegio }}@if (s.mesa.localidad) { ({{ s.mesa.localidad }}) } · Censo {{ censo() }}
            </p>
          </div>
          <button type="button" class="boton cerrar" aria-label="Cerrar" (click)="cerrarSiLibre()" [disabled]="fase() === 'enviando'">✕</button>
        </header>

        @if (fase() === 'resultado' && resultado(); as r) {
          <div class="dialogo-cuerpo resultado" role="status" aria-live="polite">
            @switch (r.estado) {
              @case ('GUARDADO') {
                <p class="ok-texto grande">✔ Guardado: {{ nombreTipo() }}</p>
                <p>El dato de la mesa {{ s.mesa.codigo }} ya está en el panel y el interventor no podrá modificarlo.</p>
              }
              @case ('PENDIENTE') {
                <p class="grande"><strong>Enviado, pendiente de confirmar</strong></p>
                <p>El servidor lo ha aceptado pero aún no lo ha guardado. Aparecerá en el panel en unos instantes; si no, vuelve a abrir la mesa y comprueba el dato.</p>
              }
              @case ('RECHAZADO') {
                <p class="error grande" role="alert">El servidor ha rechazado el dato</p>
                <p class="error" role="alert">{{ r.motivo }}</p>
              }
              @case ('ERROR') {
                <p class="error grande" role="alert">No se ha podido guardar</p>
                <p class="error" role="alert">{{ r.motivo }}</p>
              }
            }
            <div class="acciones">
              @if (r.estado === 'RECHAZADO' || r.estado === 'ERROR') {
                <button type="button" class="boton primario" (click)="fase.set('editando')">Volver al formulario</button>
              } @else {
                <button type="button" class="boton" (click)="fase.set('editando')">Seguir editando</button>
              }
              <button type="button" class="boton" [class.primario]="r.estado === 'GUARDADO' || r.estado === 'PENDIENTE'" (click)="edicion.cerrar()">Cerrar</button>
            </div>
          </div>
        } @else {
          <form class="dialogo-cuerpo" (submit)="$event.preventDefault(); guardar()" novalidate>
            <label class="campo">
              <span>Dato a introducir</span>
              <select name="tipo" [value]="tipo()" (change)="cambiarTipo($any($event.target).value)" [disabled]="fase() === 'enviando'">
                @for (t of tipos; track t.valor) {
                  <option [value]="t.valor" [selected]="t.valor === tipo()">{{ t.texto }}</option>
                }
              </select>
            </label>

            @if (fijado()) {
              <p class="nota-fijado">🔒 Este dato ya lo introdujo coordinación. Puedes corregirlo; el interventor sigue sin poder modificarlo.</p>
            }

            <div class="campos">
              <label class="campo" [class.invalido]="campoError('votantes')">
                <span>Votantes</span>
                <input
                  #primero
                  name="votantes"
                  inputmode="numeric"
                  autocomplete="off"
                  [value]="datos().votantes"
                  (input)="cambiar('votantes', $any($event.target).value)"
                  [attr.aria-invalid]="campoError('votantes') ? 'true' : null"
                  [attr.aria-describedby]="campoError('votantes') ? 'err-votantes' : null"
                  [disabled]="fase() === 'enviando'"
                />
                @if (campoError('votantes'); as m) { <small id="err-votantes" class="error">{{ m }}</small> }
              </label>
              @if (escrutinio()) {
                <label class="campo" [class.invalido]="campoError('blancos')">
                  <span>Votos en blanco</span>
                  <input
                    name="blancos"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="datos().blancos"
                    (input)="cambiar('blancos', $any($event.target).value)"
                    [attr.aria-invalid]="campoError('blancos') ? 'true' : null"
                    [disabled]="fase() === 'enviando'"
                  />
                </label>
                <label class="campo" [class.invalido]="campoError('nulos')">
                  <span>Votos nulos</span>
                  <input
                    name="nulos"
                    inputmode="numeric"
                    autocomplete="off"
                    [value]="datos().nulos"
                    (input)="cambiar('nulos', $any($event.target).value)"
                    [attr.aria-invalid]="campoError('nulos') ? 'true' : null"
                    [disabled]="fase() === 'enviando'"
                  />
                </label>
              }
            </div>

            @if (escrutinio()) {
              <fieldset class="candidaturas-campos">
                <legend>Votos por candidatura</legend>
                <div class="campos">
                  @for (c of candidaturas(); track c.siglas) {
                    <label class="campo" [class.invalido]="campoError('v:' + c.siglas)">
                      <span><span class="muestra" [style.background]="color(c.siglas)"></span>{{ c.siglas }}</span>
                      <input
                        [name]="'v-' + c.siglas"
                        inputmode="numeric"
                        autocomplete="off"
                        [attr.title]="c.nombre"
                        [value]="datos().votos[c.siglas] ?? ''"
                        (input)="cambiarVoto(c.siglas, $any($event.target).value)"
                        [attr.aria-invalid]="campoError('v:' + c.siglas) ? 'true' : null"
                        [disabled]="fase() === 'enviando'"
                      />
                    </label>
                  }
                </div>
              </fieldset>
              <p class="suma" [class.mal]="sumaMal()" [class.bien]="sumaBien()" role="status">
                @if (validacion().emitidos !== null) {
                  Votos emitidos: <strong>{{ num(validacion().emitidos) }}</strong> de <strong>{{ votantesTexto() }}</strong> votantes
                  @if (sumaBien()) { ✔ } @else if (sumaMal()) { ✖ }
                } @else {
                  Votos emitidos: completa todos los campos para comprobar la suma.
                }
              </p>
            }

            <label class="campo">
              <span>Motivo (opcional)</span>
              <textarea
                name="motivo"
                rows="2"
                maxlength="1000"
                placeholder="Ej.: dictado por teléfono por el presidente de la mesa"
                [value]="motivo()"
                (input)="motivo.set($any($event.target).value)"
                [disabled]="fase() === 'enviando'"
              ></textarea>
            </label>

            @if (mostrarErrores() && validacion().errores.length) {
              <ul class="lista-errores" role="alert">
                @for (e of validacion().errores; track e) { <li>{{ e }}</li> }
              </ul>
            }

            <p class="aviso-bloqueo">
              <strong>Al guardar, el interventor de esta mesa ya no podrá modificar este dato.</strong>
              Podrás volver a corregirlo desde aquí.
            </p>

            <div class="acciones">
              <button type="button" class="boton" (click)="cerrarSiLibre()" [disabled]="fase() === 'enviando'">Cancelar</button>
              <button type="submit" class="boton primario" [disabled]="fase() === 'enviando'">
                {{ fase() === 'enviando' ? 'Guardando…' : 'Guardar dato' }}
              </button>
            </div>
          </form>
        }
      </div>
    }
  `,
})
export class Edicion {
  protected readonly edicion = inject(EdicionServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly tipos = TIPOS_EDICION;
  protected readonly solicitud = this.edicion.solicitud;
  protected readonly tipo = signal<TipoPendiente>('PARTICIPACION_12');
  protected readonly datos = signal<FormularioDatos>({ votantes: '', blancos: '', nulos: '', votos: {} });
  protected readonly motivo = signal('');
  protected readonly fase = signal<Fase>('editando');
  protected readonly resultado = signal<ResultadoEnvio | null>(null);
  /** Los errores se muestran tras el primer intento de guardar o al empezar a teclear. */
  protected readonly tocado = signal(false);
  protected readonly intentado = signal(false);

  protected readonly escrutinio = computed(() => esEscrutinio(this.tipo()));
  protected readonly censo = computed(() => this.solicitud()?.mesa.censo ?? 0);
  protected readonly nombreTipo = computed(() => TIPOS_EDICION.find((t) => t.valor === this.tipo())?.texto ?? '');
  protected readonly fijado = computed(() => {
    const s = this.solicitud();
    return !!s && fijadoPorCoordinacion(s.mesa, this.tipo());
  });
  protected readonly candidaturas = computed(() => {
    const s = this.solicitud();
    if (!s) return [];
    return this.tipo() === 'ESCRUTINIO_MUNICIPAL' ? s.candidaturasMunicipales : s.candidaturasAutonomicas;
  });
  protected readonly validacion = computed(() => validar(this.tipo(), this.censo(), this.datos(), this.candidaturas()));
  protected readonly mostrarErrores = computed(() => this.tocado() || this.intentado());
  protected readonly votantesTexto = computed(() => this.datos().votantes.trim() || '—');
  protected readonly sumaBien = computed(() => {
    const v = this.validacion();
    return v.emitidos !== null && String(v.emitidos) === this.datos().votantes.trim();
  });
  protected readonly sumaMal = computed(() => this.validacion().emitidos !== null && !this.sumaBien());

  constructor() {
    // Al abrir una solicitud nueva se reinicia todo, precargado con el valor actual de la mesa.
    effect(() => {
      const s = this.solicitud();
      untracked(() => {
        if (!s) return;
        this.tipo.set(s.tipo);
        this.cargar();
        this.motivo.set('');
        this.fase.set('editando');
        this.resultado.set(null);
        this.tocado.set(false);
        this.intentado.set(false);
        setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('input[name="votantes"]')?.focus());
      });
    });
  }

  protected color(siglas: string): string {
    return colorCandidatura(siglas);
  }

  protected num(n: number | null): string {
    return n === null ? '—' : formatoNumero(n);
  }

  protected campoError(campo: string): string | null {
    return this.mostrarErrores() ? (this.validacion().campos[campo] ?? null) : null;
  }

  protected cambiarTipo(valor: string): void {
    this.tipo.set(valor as TipoPendiente);
    this.cargar();
    this.tocado.set(false);
    this.intentado.set(false);
  }

  protected cambiar(campo: 'votantes' | 'blancos' | 'nulos', valor: string): void {
    this.datos.update((d) => ({ ...d, [campo]: valor }));
    this.tocado.set(true);
  }

  protected cambiarVoto(siglas: string, valor: string): void {
    this.datos.update((d) => ({ ...d, votos: { ...d.votos, [siglas]: valor } }));
    this.tocado.set(true);
  }

  protected cerrarSiLibre(): void {
    if (this.fase() !== 'enviando') this.edicion.cerrar();
  }

  protected async guardar(): Promise<void> {
    const s = this.solicitud();
    if (!s || this.fase() === 'enviando') return;
    this.intentado.set(true);
    if (this.validacion().errores.length) return;
    this.fase.set('enviando');
    const envio = construirEnvio(
      s.mesa.codigo,
      this.tipo(),
      this.datos(),
      this.candidaturas(),
      this.motivo(),
      crypto.randomUUID(),
      new Date(),
    );
    const r = await this.edicion.enviar(envio);
    if (this.solicitud() !== s) return; // se cerró o se abrió otra mesa mientras tanto
    this.resultado.set(r);
    this.fase.set('resultado');
  }

  private cargar(): void {
    const s = this.solicitud();
    if (!s) return;
    this.datos.set(precargar(s.mesa, this.tipo(), this.candidaturas()));
  }
}
