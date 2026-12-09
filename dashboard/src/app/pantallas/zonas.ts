import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { mensajeDeError } from '../nucleo/edicion.servicio';
import { Zona, concejosConZona, puedeBorrarse, textoCoordinadores, validarNuevaZona } from '../nucleo/zonas';
import { ZonasServicio } from '../nucleo/zonas.servicio';

/** Pestaña Zonas (solo coordinación central): zonas, sus concejos y coordinadores. Las confirmaciones son en la propia página. */
@Component({
  selector: 'app-zonas',
  template: `
    <section class="tarjeta">
      <div class="tarjeta-titulo">
        <h2>Zonas <span class="suave subtitulo">{{ zonas.zonas().length }} zonas · {{ totalConcejos() + zonas.sinZona().length }} concejos</span></h2>
        <button type="button" class="boton" (click)="zonas.cargar()" [disabled]="zonas.cargando()">{{ zonas.cargando() ? 'Actualizando…' : 'Actualizar' }}</button>
      </div>
      <p class="suave">Por defecto son las 18 Juntas Electorales de Zona de Asturias (partidos judiciales). Cada coordinador de zona ve y gestiona solo las mesas de sus zonas.</p>
      @if (zonas.error(); as e) { <p class="error" role="alert">{{ e }}</p> }
      @if (mensaje(); as m) { <p class="ok-texto" role="status">{{ m }}</p> }
      @if (fallo(); as f) { <p class="error" role="alert">{{ f }}</p> }

      <form class="nueva-zona" (submit)="$event.preventDefault(); crear()" novalidate>
        <h3 class="subtitulo">Nueva zona</h3>
        <div class="herramientas">
          <label class="selector"><span>Código</span>
            <input name="codigo" maxlength="30" autocomplete="off" [value]="codigoNuevo()" (input)="codigoNuevo.set($any($event.target).value)" placeholder="JEZ-19" />
          </label>
          <label class="selector"><span>Nombre</span>
            <input name="nombre" maxlength="100" autocomplete="off" [value]="nombreNuevo()" (input)="nombreNuevo.set($any($event.target).value)" />
          </label>
          <button type="submit" class="boton primario" [disabled]="ocupado()">Crear zona</button>
        </div>
      </form>

      <div class="restablecer">
        @if (!confirmandoRestablecer()) {
          <button type="button" class="boton" (click)="confirmandoRestablecer.set(true)" [disabled]="ocupado()">Restablecer Juntas Electorales de Zona…</button>
        } @else {
          <div class="confirmacion" role="alertdialog" aria-labelledby="rest-titulo" aria-describedby="rest-texto">
            <h3 id="rest-titulo">¿Restablecer las zonas?</h3>
            <p id="rest-texto">Los concejos vuelven a la asignación oficial de las 18 Juntas Electorales de Zona. Se pierden los cambios hechos a mano en la asignación de concejos.</p>
            <div class="acciones">
              <button type="button" class="boton" (click)="confirmandoRestablecer.set(false)" [disabled]="ocupado()">Cancelar</button>
              <button type="button" class="boton primario" (click)="restablecer()" [disabled]="ocupado()">{{ ocupado() ? 'Restableciendo…' : 'Sí, restablecer' }}</button>
            </div>
          </div>
        }
      </div>
    </section>

    @if (zonas.sinZona().length) {
      <section class="tarjeta zona" aria-label="Concejos sin zona">
        <header class="tarjeta-titulo"><h2>Sin zona <span class="suave subtitulo">{{ zonas.sinZona().length }} concejos</span></h2></header>
        <p class="suave">Estos concejos no pertenecen a ninguna zona: nadie los coordina por zona. Asígnalos a una.</p>
        <ul class="concejos-zona">
          @for (c of zonas.sinZona(); track c.id) {
            <li>
              <span>{{ c.nombre }}</span>
              <label class="mover">
                <span class="visualmente-oculto">Asignar {{ c.nombre }} a una zona</span>
                <select [attr.aria-label]="'Asignar ' + c.nombre + ' a una zona'" (change)="mover(c.id, $any($event.target).value); $any($event.target).value = ''" [disabled]="ocupado()">
                  <option value="">Asignar a…</option>
                  @for (o of zonas.zonas(); track o.id) { <option [value]="o.id">{{ o.nombre }}</option> }
                </select>
              </label>
            </li>
          }
        </ul>
      </section>
    }

    @for (z of zonas.zonas(); track z.id) {
      <section class="tarjeta zona" [attr.aria-label]="'Zona ' + z.nombre">
        <header class="tarjeta-titulo">
          @if (editando() === z.id) {
            <form class="editar-nombre" (submit)="$event.preventDefault(); renombrar(z)" novalidate>
              <input name="nombre-zona" maxlength="100" [attr.aria-label]="'Nombre de la zona ' + z.codigo" [value]="nombreEdicion()" (input)="nombreEdicion.set($any($event.target).value)" />
              <button type="submit" class="boton mini primario" [disabled]="ocupado()">Guardar</button>
              <button type="button" class="boton mini" (click)="editando.set(null)" [disabled]="ocupado()">Cancelar</button>
            </form>
          } @else {
            <h2>{{ z.nombre }} <span class="codigo suave">{{ z.codigo }}</span></h2>
            <span class="acciones-zona">
              <button type="button" class="boton mini" (click)="editar(z)">Renombrar</button>
              @if (borrable(z)) {
                @if (borrando() === z.id) {
                  <span class="confirmacion en-linea" role="alertdialog" [attr.aria-label]="'Confirmar el borrado de ' + z.nombre">
                    ¿Borrar «{{ z.nombre }}»?
                    <button type="button" class="boton mini primario" (click)="borrar(z)" [disabled]="ocupado()">Sí, borrar</button>
                    <button type="button" class="boton mini" (click)="borrando.set(null)" [disabled]="ocupado()">No</button>
                  </span>
                } @else {
                  <button type="button" class="boton mini" (click)="borrando.set(z.id)">Borrar</button>
                }
              }
            </span>
          }
        </header>
        <p class="suave">{{ z.mesas }} mesas · {{ z.concejos.length }} concejos · Coordinación: <strong>{{ coordinadores(z) }}</strong></p>
        @if (z.coordinadores.length === 0 && z.concejos.length > 0) {
          <p class="suave pie">Asigna coordinadores desde la pestaña Usuarios (perfil «Coordinador de zona»).</p>
        }
        @if (z.concejos.length) {
          <ul class="concejos-zona">
            @for (c of z.concejos; track c.id) {
              <li>
                <span>{{ c.nombre }}</span>
                <label class="mover">
                  <span class="visualmente-oculto">Mover {{ c.nombre }} a otra zona</span>
                  <select [attr.aria-label]="'Mover ' + c.nombre + ' a otra zona'" (change)="mover(c.id, $any($event.target).value); $any($event.target).value = ''" [disabled]="ocupado()">
                    <option value="">Mover a…</option>
                    @for (o of otras(z); track o.id) { <option [value]="o.id">{{ o.nombre }}</option> }
                  </select>
                </label>
              </li>
            }
          </ul>
        } @else {
          <p class="suave">Sin concejos: se puede borrar o mover concejos a ella desde otra zona.</p>
        }
      </section>
    }
  `,
})
export class ZonasPantalla implements OnInit {
  protected readonly zonas = inject(ZonasServicio);

  protected readonly codigoNuevo = signal('');
  protected readonly nombreNuevo = signal('');
  protected readonly editando = signal<number | null>(null);
  protected readonly nombreEdicion = signal('');
  protected readonly borrando = signal<number | null>(null);
  protected readonly confirmandoRestablecer = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly mensaje = signal<string | null>(null);
  protected readonly fallo = signal<string | null>(null);

  protected readonly totalConcejos = computed(() => concejosConZona(this.zonas.zonas()).length);
  protected borrable = puedeBorrarse;
  protected coordinadores = textoCoordinadores;

  ngOnInit(): void {
    void this.zonas.cargar();
    void this.zonas.cargarSinZona();
  }

  protected otras(z: Zona): Zona[] {
    return this.zonas.zonas().filter((o) => o.id !== z.id);
  }

  protected editar(z: Zona): void {
    this.nombreEdicion.set(z.nombre);
    this.editando.set(z.id);
  }

  private async ejecutar(operacion: () => Promise<void>, aviso: string): Promise<boolean> {
    if (this.ocupado()) return false;
    this.ocupado.set(true);
    this.mensaje.set(null);
    this.fallo.set(null);
    try {
      await operacion();
      await this.zonas.cargarSinZona();
      this.mensaje.set(aviso);
      return true;
    } catch (e) {
      this.fallo.set(mensajeDeError(e));
      return false;
    } finally {
      this.ocupado.set(false);
    }
  }

  protected async crear(): Promise<void> {
    const error = validarNuevaZona(this.codigoNuevo(), this.nombreNuevo(), this.zonas.zonas());
    if (error) {
      this.mensaje.set(null);
      this.fallo.set(error);
      return;
    }
    if (await this.ejecutar(() => this.zonas.crear(this.codigoNuevo(), this.nombreNuevo()), 'Zona creada.')) {
      this.codigoNuevo.set('');
      this.nombreNuevo.set('');
    }
  }

  protected async renombrar(z: Zona): Promise<void> {
    const nombre = this.nombreEdicion().trim();
    if (!nombre) {
      this.fallo.set('El nombre no puede estar vacío.');
      return;
    }
    if (await this.ejecutar(() => this.zonas.renombrar(z, nombre), 'Zona renombrada.')) this.editando.set(null);
  }

  protected async borrar(z: Zona): Promise<void> {
    await this.ejecutar(() => this.zonas.borrar(z.id), `Zona «${z.nombre}» borrada.`);
    this.borrando.set(null);
  }

  protected async mover(concejoId: number, destino: string): Promise<void> {
    if (!destino) return;
    await this.ejecutar(() => this.zonas.moverConcejos(Number(destino), [concejoId]), 'Concejo movido.');
  }

  protected async restablecer(): Promise<void> {
    await this.ejecutar(() => this.zonas.restablecer(), 'Zonas restablecidas a las Juntas Electorales de Zona.');
    this.confirmandoRestablecer.set(false);
  }
}
