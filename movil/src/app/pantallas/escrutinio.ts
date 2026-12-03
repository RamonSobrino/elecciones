import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AVISO_COORDINACION, Candidatura, datosDeCoordinacion, estaBloqueado, ETIQUETA_TIPO, Mesa, TipoEnvio } from '../dominio/modelos';
import { ValidadorEnvio, sumaCandidaturas } from '../dominio/validador-envio';
import { FotoActaComponente } from '../actas/foto-acta';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { Sesion } from '../nucleo/sesion';
import { parseEntero } from '../nucleo/numeros';

@Component({
  selector: 'app-escrutinio',
  imports: [RouterLink, FotoActaComponente],
  template: `
    <a class="volver" [routerLink]="volverA()">&larr; {{ sesion.esApoderado() ? 'Mesa ' + codigo : 'Mi mesa' }}</a>
    <h1>{{ titulo }}</h1>
    @if (mesa(); as m) {
      @if (candidaturas().length === 0 && !bloqueado()) {
        <p class="error" role="alert">Esta mesa no trae candidaturas para este escrutinio. Vuelve a Mi mesa y actualiza.</p>
      } @else {
      <p>Mesa {{ m.codigo }} · Censo {{ m.censo }}</p>
      @if (bloqueado()) {
        <p class="aviso-local" role="status" id="aviso-coordinacion">{{ avisoCoordinacion }}</p>
        <section class="tarjeta" aria-label="Datos de coordinación">
          @for (c of candidaturas(); track c.siglas) {
            <div class="linea"><span>{{ c.siglas }}</span><strong>{{ datosCoord()?.votosCandidaturas?.[c.siglas] ?? '—' }}</strong></div>
          }
          <div class="linea"><span>Blancos</span><strong>{{ datosCoord()?.votosBlancos ?? '—' }}</strong></div>
          <div class="linea"><span>Nulos</span><strong>{{ datosCoord()?.votosNulos ?? '—' }}</strong></div>
          <div class="linea"><span>Votantes</span><strong>{{ datosCoord()?.votantes ?? '—' }}</strong></div>
        </section>
      } @else if (!confirmando()) {
        @for (c of candidaturas(); track c.siglas) {
          <label [for]="'c-' + c.siglas">{{ c.siglas }} <span class="suave">{{ c.nombre }}</span></label>
          <input [id]="'c-' + c.siglas" inputmode="numeric" autocomplete="off" [value]="votosTexto()[c.siglas] ?? ''"
                 (input)="cambiarVoto(c.siglas, $any($event.target).value)" />
        }
        <label for="blancos">Votos en blanco</label>
        <input id="blancos" inputmode="numeric" autocomplete="off" [value]="blancos()" (input)="blancos.set($any($event.target).value)" />
        <label for="nulos">Votos nulos</label>
        <input id="nulos" inputmode="numeric" autocomplete="off" [value]="nulos()" (input)="nulos.set($any($event.target).value)" />
        <label for="votantes">Votantes</label>
        <input id="votantes" inputmode="numeric" autocomplete="off" [value]="votantes()" (input)="votantes.set($any($event.target).value)" />
        <label for="obs">Observaciones (opcional)</label>
        <textarea id="obs" rows="2" maxlength="1000" [value]="observaciones()" (input)="observaciones.set($any($event.target).value)"></textarea>

        <div id="suma" [class]="'suma ' + (cuadra() ? 'cuadra' : 'nocuadra')" aria-live="polite">
          Candidaturas {{ sumaCand() }} + blancos {{ blancosNum() }} + nulos {{ nulosNum() }} = <strong>{{ total() }}</strong>
          <br />Votantes: <strong>{{ votantesNum() ?? '—' }}</strong>
          <br /><strong>{{ cuadra() ? 'Cuadra' : 'No cuadra' }}</strong>
        </div>
        @for (e of errores(); track e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        <button class="boton" (click)="revisar()">Revisar y enviar</button>
      } @else {
        <section class="tarjeta" aria-label="Resumen">
          <h2>Confirma el {{ titulo.toLowerCase() }}</h2>
          @for (c of candidaturas(); track c.siglas) {
            <div class="linea"><span>{{ c.siglas }}</span><strong>{{ votosTexto()[c.siglas] }}</strong></div>
          }
          <div class="linea"><span>Blancos</span><strong>{{ blancos() }}</strong></div>
          <div class="linea"><span>Nulos</span><strong>{{ nulos() }}</strong></div>
          <div class="linea"><span>Votantes</span><strong>{{ votantes() }}</strong></div>
        </section>
        <button class="boton" (click)="confirmar()" [disabled]="guardando()">Confirmar y enviar</button>
        <button class="boton secundario" (click)="confirmando.set(false)">Volver y corregir</button>
      }
      <app-foto-acta [mesa]="codigo" [tipo]="tipo" [enServidor]="m.actas?.[tipo] ?? 0" />
      }
    } @else {
      <p class="error">No hay datos de la mesa. Vuelve a Mi mesa y actualiza.</p>
    }
  `,
})
export class Escrutinio {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly cola = inject(ColaEnvios);
  private readonly validador = new ValidadorEnvio();

  protected readonly sesion = inject(Sesion);
  protected readonly codigo = this.ruta.snapshot.paramMap.get('codigo') ?? '';
  private readonly api = inject(ApiServidor);

  protected volverA(): string[] {
    return this.sesion.esApoderado() ? ['/mesa', this.codigo] : ['/mesa'];
  }

  private readonly guardadas = this.api.mesas;
  protected readonly mesa = computed<Mesa | undefined>(() => this.guardadas()?.mesas.find((m) => m.codigo === this.codigo));
  protected readonly tipo: TipoEnvio = this.ruta.snapshot.data['tipo'] === 'ESCRUTINIO_MUNICIPAL' ? 'ESCRUTINIO_MUNICIPAL' : 'ESCRUTINIO';
  protected readonly titulo = ETIQUETA_TIPO[this.tipo];
  protected readonly candidaturas = computed<Candidatura[]>(() =>
    [...(this.tipo === 'ESCRUTINIO_MUNICIPAL' ? (this.mesa()?.candidaturasMunicipales ?? []) : (this.guardadas()?.candidaturas ?? []))].sort(
      (a, b) => a.orden - b.orden,
    ),
  );
  protected readonly avisoCoordinacion = AVISO_COORDINACION;
  /** Coordinación ya fijó este dato: solo lectura y sin envío. */
  protected readonly bloqueado = computed(() => estaBloqueado(this.mesa(), this.tipo));
  protected readonly datosCoord = computed(() => datosDeCoordinacion(this.mesa(), this.tipo));

  protected readonly votosTexto = signal<Record<string, string>>({});
  protected readonly blancos = signal('');
  protected readonly nulos = signal('');
  protected readonly votantes = signal('');
  protected readonly observaciones = signal('');
  protected readonly confirmando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errores = signal<string[]>([]);

  protected readonly votosNum = computed(() =>
    Object.fromEntries(this.candidaturas().map((c) => [c.siglas, parseEntero(this.votosTexto()[c.siglas] ?? '')])),
  );
  protected readonly sumaCand = computed(() => sumaCandidaturas(this.votosNum()));
  protected readonly blancosNum = computed(() => this.numero(parseEntero(this.blancos())));
  protected readonly nulosNum = computed(() => this.numero(parseEntero(this.nulos())));
  protected readonly votantesNum = computed(() => parseEntero(this.votantes()));
  protected readonly total = computed(() => this.sumaCand() + this.blancosNum() + this.nulosNum());
  protected readonly cuadra = computed(() => this.votantesNum() !== null && this.total() === this.votantesNum());

  constructor() {
    void this.api.refrescar(); // por si coordinación ha fijado el dato desde la última vez
  }

  private numero(n: number | null): number {
    return n !== null && Number.isInteger(n) ? n : 0;
  }

  protected cambiarVoto(siglas: string, texto: string): void {
    this.votosTexto.update((v) => ({ ...v, [siglas]: texto }));
  }

  protected revisar(): void {
    const m = this.mesa();
    if (!m || this.bloqueado()) return;
    const errores = this.validador.validar(
      {
        tipo: this.tipo,
        votantes: this.votantesNum(),
        votosBlancos: parseEntero(this.blancos()),
        votosNulos: parseEntero(this.nulos()),
        votosCandidaturas: this.votosNum(),
      },
      m.censo,
      this.candidaturas().map((c) => c.siglas),
    );
    this.errores.set(errores);
    this.confirmando.set(errores.length === 0);
  }

  protected async confirmar(): Promise<void> {
    if (this.guardando() || this.bloqueado()) return;
    this.guardando.set(true);
    // Primero se guarda en local (no se pierde aunque se cierre la app); el envío sale después.
    await this.cola.encolar({
      mesa: this.codigo,
      tipo: this.tipo,
      votantes: this.votantesNum() as number,
      votosBlancos: this.blancosNum(),
      votosNulos: this.nulosNum(),
      votosCandidaturas: this.votosNum() as Record<string, number>,
      observaciones: this.observaciones().trim(),
    });
    void this.cola.procesar({ forzar: true });
    await this.router.navigateByUrl('/enviados');
  }
}
