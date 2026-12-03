import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ETIQUETA_TIPO, Mesa, TipoEnvio } from '../dominio/modelos';
import { ValidadorEnvio } from '../dominio/validador-envio';
import { ColaEnvios } from '../envios/cola-envios';
import { ApiServidor } from '../nucleo/api-servidor';
import { parseEntero } from '../nucleo/numeros';

@Component({
  selector: 'app-participacion',
  imports: [RouterLink],
  template: `
    <a class="volver" routerLink="/mesa">&larr; Mi mesa</a>
    <h1>{{ titulo }}</h1>
    @if (mesa(); as m) {
      <p>Mesa {{ m.codigo }} · Censo {{ m.censo }}</p>
      @if (!confirmando()) {
        <label for="votantes">Votantes que han votado</label>
        <input id="votantes" inputmode="numeric" autocomplete="off" [value]="texto()"
               (input)="texto.set($any($event.target).value)" />
        @for (e of errores(); track e) {
          <p class="error" role="alert">{{ e }}</p>
        }
        <button class="boton" (click)="revisar()">Revisar y enviar</button>
      } @else {
        <section class="tarjeta" aria-label="Resumen">
          <h2>Confirma el envío</h2>
          <p>{{ titulo }} · mesa {{ m.codigo }}</p>
          <p class="grande">{{ votantes() }} votantes</p>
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

  private readonly codigo = this.ruta.snapshot.paramMap.get('codigo') ?? '';
  protected readonly tipo: TipoEnvio = this.ruta.snapshot.paramMap.get('hora') === '18' ? 'PARTICIPACION_18' : 'PARTICIPACION_14';
  protected readonly titulo = ETIQUETA_TIPO[this.tipo];
  protected readonly mesa = signal<Mesa | undefined>(
    inject(ApiServidor).misMesasGuardadas()?.mesas.find((m) => m.codigo === this.codigo),
  );

  protected readonly texto = signal('');
  protected readonly votantes = computed(() => parseEntero(this.texto()));
  protected readonly confirmando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly errores = signal<string[]>([]);

  protected revisar(): void {
    const m = this.mesa();
    if (!m) return;
    const errores = this.validador.validar({ tipo: this.tipo, votantes: this.votantes() }, m.censo, []);
    this.errores.set(errores);
    this.confirmando.set(errores.length === 0);
  }

  protected async confirmar(): Promise<void> {
    const votantes = this.votantes();
    if (this.guardando() || votantes === null) return;
    this.guardando.set(true);
    // Primero se guarda en local (no se pierde aunque se cierre la app); el envío sale después.
    await this.cola.encolar({ mesa: this.codigo, tipo: this.tipo, votantes });
    void this.cola.procesar({ forzar: true });
    await this.router.navigateByUrl('/enviados');
  }
}
