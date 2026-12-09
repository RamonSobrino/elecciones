import { Component, ElementRef, OnDestroy, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { mensajeDeError } from '../nucleo/edicion.servicio';
import {
  DatosNuevo,
  MesaAsignable,
  MesaDeUsuario,
  TEXTO_ESTADO,
  TEXTO_PERFIL,
  Usuario,
  datosDe,
  datosVacios,
  enlaceTelefono,
  enlaceWhatsapp,
  lugarMesa,
  estadoUsuario,
  nombreCompleto,
  validarDatos,
} from '../nucleo/usuarios';
import { UsuariosServicio } from '../nucleo/usuarios.servicio';
import { Sesion } from '../nucleo/sesion';
import { ZonasServicio } from '../nucleo/zonas.servicio';

interface Clave {
  valor: string;
  usuario: string;
  nombre: string;
  telefono: string | null;
}

type CampoDato = 'usuario' | 'nombre' | 'apellidos' | 'dni' | 'telefono' | 'email' | 'notas';

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Ficha (diálogo) de un usuario: datos personales, asignación y contraseña. `usuario` null = crear uno nuevo. */
@Component({
  selector: 'app-usuario-ficha',
  template: `
    <div class="telon" (click)="cerrarFicha()" aria-hidden="true"></div>
    <div class="dialogo dialogo-ancho" role="dialog" aria-modal="true" aria-labelledby="ficha-titulo" (keydown)="teclas($event)">
      <header class="dialogo-cabecera">
        <div>
          <h2 id="ficha-titulo">{{ actual() ? nombreTitulo() : 'Nuevo usuario' }}</h2>
          @if (actual(); as u) {
            <p class="dialogo-sub">
              <span class="codigo">{{ u.usuario }}</span> · {{ textoPerfil() }} ·
              <span [class]="'chip estado ' + estado()">{{ textoEstado() }}</span>
            </p>
          } @else {
            <p class="suave dialogo-sub">Se generará una contraseña temporal que tendrás que pasarle al usuario.</p>
          }
        </div>
        <button type="button" class="boton cerrar" aria-label="Cerrar" (click)="cerrarFicha()">✕</button>
      </header>

      <div class="dialogo-cuerpo">
        @if (clave(); as c) {
          <section class="clave-caja" role="status" aria-live="polite" aria-labelledby="clave-titulo">
            <h3 id="clave-titulo">Contraseña temporal de {{ c.usuario }}</h3>
            <div class="clave-fila">
              <output class="clave-valor" aria-label="Contraseña temporal">{{ c.valor }}</output>
              <button type="button" class="boton" (click)="copiar(c.valor)">{{ copiado() ? '✔ Copiada' : 'Copiar' }}</button>
            </div>
            <p class="clave-ayuda"><strong>Solo se muestra ahora.</strong> Pásasela al usuario; al entrar tendrá que cambiarla.</p>
            <div class="acciones izq">
              @if (enlaceWa(c); as wa) {
                <a class="boton" [href]="wa" target="_blank" rel="noopener">Enviar por WhatsApp</a>
              }
              @if (enlaceTel(c); as tel) {
                <a class="boton" [href]="tel" [attr.aria-label]="'Llamar al ' + c.telefono">Llamar</a>
              }
              @if (!c.telefono) {
                <span class="suave">Sin teléfono: añádelo en los datos para poder avisarle por WhatsApp.</span>
              }
              <button type="button" class="boton" (click)="clave.set(null)">Ocultar</button>
            </div>
          </section>
        }

        @if (confirmando()) {
          <section class="confirmacion" role="alertdialog" aria-labelledby="conf-titulo" aria-describedby="conf-texto">
            <h3 id="conf-titulo">¿Reenviar la contraseña?</h3>
            <p id="conf-texto">
              Se generará una contraseña temporal nueva para <strong>{{ actual()?.usuario }}</strong>. La actual dejará de valer y tendrá que cambiarla al entrar.
            </p>
            <div class="acciones">
              <button type="button" class="boton" (click)="confirmando.set(false)" [disabled]="ocupado()">Cancelar</button>
              <button type="button" class="boton primario" (click)="reenviar()" [disabled]="ocupado()">
                {{ ocupado() ? 'Generando…' : 'Generar contraseña' }}
              </button>
            </div>
          </section>
        }

        @if (errorClave(); as e) {
          <p class="error" role="alert">{{ e }}</p>
        }

        <form (submit)="$event.preventDefault(); guardar()" novalidate aria-label="Datos personales" class="form-datos">
          <fieldset class="grupo-campos" [disabled]="ocupado()">
            <legend>Datos personales</legend>
            @if (!actual()) {
              <label class="campo" [class.invalido]="err('usuario')">
                <span>Usuario</span>
                <input name="usuario" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="64"
                  [value]="datos().usuario" (input)="cambiar('usuario', $any($event.target).value)"
                  [attr.aria-invalid]="err('usuario') ? 'true' : null" [attr.aria-describedby]="'ayuda-usuario' + (err('usuario') ? ' err-usuario' : '')" />
                <small id="ayuda-usuario" class="suave">Para entrar en la app. Minúsculas, números, punto, guion y guion bajo (3–64).</small>
                @if (err('usuario'); as m) { <small id="err-usuario" class="error">{{ m }}</small> }
              </label>
              <fieldset class="perfil-radios">
                <legend>Perfil</legend>
                <label><input type="radio" name="perfil" value="INTERVENTOR" [checked]="datos().perfil === 'INTERVENTOR'" (change)="cambiarPerfil('INTERVENTOR')" /> Interventor <small class="suave">(una mesa)</small></label>
                <label><input type="radio" name="perfil" value="APODERADO" [checked]="datos().perfil === 'APODERADO'" (change)="cambiarPerfil('APODERADO')" /> Apoderado <small class="suave">(todas las mesas de sus concejos)</small></label>
                @if (sesion.esCentral()) {
                  <label><input type="radio" name="perfil" value="COORDINADOR_ZONA" [checked]="datos().perfil === 'COORDINADOR_ZONA'" (change)="cambiarPerfil('COORDINADOR_ZONA')" /> Coordinador de zona <small class="suave">(todas las mesas de sus zonas)</small></label>
                }
              </fieldset>
            }
            <div class="campos">
              <label class="campo" [class.invalido]="err('nombre')">
                <span>Nombre</span>
                <input name="nombre" autocomplete="given-name" maxlength="200"
                  [value]="datos().nombre" (input)="cambiar('nombre', $any($event.target).value)"
                  [attr.aria-invalid]="err('nombre') ? 'true' : null" [attr.aria-describedby]="err('nombre') ? 'err-nombre' : null" [attr.aria-required]="'true'" />
                @if (err('nombre'); as m) { <small id="err-nombre" class="error">{{ m }}</small> }
              </label>
              <label class="campo">
                <span>Apellidos</span>
                <input name="apellidos" autocomplete="family-name" maxlength="200" [value]="datos().apellidos" (input)="cambiar('apellidos', $any($event.target).value)" />
              </label>
              <label class="campo">
                <span>DNI</span>
                <input name="dni" autocomplete="off" maxlength="20" [value]="datos().dni" (input)="cambiar('dni', $any($event.target).value)" />
              </label>
              <label class="campo" [class.invalido]="err('telefono')">
                <span>Teléfono</span>
                <input name="telefono" type="tel" inputmode="tel" autocomplete="tel" maxlength="30"
                  [value]="datos().telefono" (input)="cambiar('telefono', $any($event.target).value)"
                  [attr.aria-invalid]="err('telefono') ? 'true' : null" [attr.aria-describedby]="err('telefono') ? 'err-telefono' : null" />
                @if (err('telefono'); as m) { <small id="err-telefono" class="error">{{ m }}</small> }
              </label>
              <label class="campo ancho" [class.invalido]="err('email')">
                <span>Correo electrónico</span>
                <input name="email" type="email" autocomplete="email" maxlength="200"
                  [value]="datos().email" (input)="cambiar('email', $any($event.target).value)"
                  [attr.aria-invalid]="err('email') ? 'true' : null" [attr.aria-describedby]="err('email') ? 'err-email' : null" />
                @if (err('email'); as m) { <small id="err-email" class="error">{{ m }}</small> }
              </label>
            </div>
            <label class="campo">
              <span>Notas</span>
              <textarea name="notas" rows="2" maxlength="500" [value]="datos().notas" (input)="cambiar('notas', $any($event.target).value)"></textarea>
            </label>
            @if (actual()) {
              <label class="casilla">
                <input type="checkbox" name="activo" [checked]="activo()" (change)="activo.set($any($event.target).checked)" />
                <span>Activo <small class="suave">(si se desmarca, no podrá entrar ni enviar datos)</small></span>
              </label>
            }
          </fieldset>

          @if (errorDatos(); as e) {
            <p class="error" role="alert">{{ e }}</p>
          }
          @if (avisoDatos(); as a) {
            <p class="ok-texto" role="status">{{ a }}</p>
          }
          <div class="acciones">
            @if (actual()) {
              <button type="button" class="boton" (click)="pedirConfirmacion()" [disabled]="ocupado() || confirmando()">Reenviar contraseña</button>
            }
            <button type="submit" class="boton primario" [disabled]="ocupado()">
              {{ ocupado() ? 'Guardando…' : actual() ? 'Guardar datos' : 'Crear usuario' }}
            </button>
          </div>
        </form>

        @if (actual(); as u) {
          @if (u.perfil === 'INTERVENTOR') {
            <section class="asignacion" aria-labelledby="asig-mesas">
              <h3 id="asig-mesas">Mesa</h3>
              @if (mesaActual(); as m) {
                <p class="mesa-actual">
                  <span class="opcion-texto"><small class="suave">Mesa asignada</small><strong class="edificio">{{ m.colegio }}</strong><small class="suave"><span class="codigo">{{ m.codigo }}</span> · {{ lugar(m) }}</small></span>
                  <button type="button" class="boton" (click)="quitarMesa()" [disabled]="ocupadoAsig()" [attr.aria-label]="'Quitar la mesa ' + m.codigo">Quitar</button>
                </p>
              } @else {
                <p class="suave mesa-actual">Sin mesa asignada</p>
              }
              <p class="suave">Un interventor solo puede tener una mesa. Al asignar otra se sustituye la actual.</p>
              <h4 class="subtitulo">Cambiar mesa</h4>
              <label class="campo">
                <span>Concejo</span>
                <select name="concejo-mesas" [value]="concejoMesas()" (change)="elegirConcejoMesas($any($event.target).value)" [disabled]="ocupadoAsig()">
                  <option value="" [selected]="!concejoMesas()">Elige un concejo…</option>
                  @for (c of usuarios.concejos(); track c.ine) {
                    <option [value]="c.ine" [selected]="c.ine === concejoMesas()">{{ c.nombre }} ({{ c.mesas }} mesas)</option>
                  }
                </select>
              </label>
              @if (cargandoMesas()) { <p class="suave" role="status">Cargando mesas…</p> }
              @if (mesasConcejo().length) {
                <label class="campo">
                  <span class="visualmente-oculto">Filtrar mesas</span>
                  <input type="search" name="filtro-mesas" placeholder="Filtrar por código, local o localidad" autocomplete="off" [value]="filtroMesas()" (input)="filtroMesas.set($any($event.target).value)" />
                </label>
                <ul class="lista-seleccion" aria-label="Mesas del concejo" role="radiogroup">
                  @for (m of mesasVisibles(); track m.codigo) {
                    <li>
                      <label class="opcion" [class.marcada]="elegida() === m.codigo">
                        <input type="radio" name="mesa-elegida" [value]="m.codigo" [checked]="elegida() === m.codigo" (change)="elegirMesa(m.codigo)" [disabled]="ocupadoAsig()" />
                        <span class="opcion-texto">
                          <strong class="edificio">{{ m.colegio }}</strong>
                          <small class="suave"><span class="codigo">{{ m.codigo }}</span> · {{ lugar(m) }}</small>
                          @if (otrosAsignados(m); as o) {
                            <small class="asignada">Ya asignada a {{ o }}</small>
                          } @else {
                            <small class="libre">Sin interventor</small>
                          }
                        </span>
                      </label>
                    </li>
                  } @empty {
                    <li class="suave vacio-texto">Ninguna mesa coincide.</li>
                  }
                </ul>
              }
              @if (errorAsig(); as e) { <p class="error" role="alert">{{ e }}</p> }
              @if (avisoAsig(); as a) { <p class="ok-texto" role="status">{{ a }}</p> }
              <div class="acciones">
                <button type="button" class="boton primario" (click)="asignarMesa()" [disabled]="ocupadoAsig() || !elegida() || elegida() === mesaActual()?.codigo">
                  {{ ocupadoAsig() ? 'Guardando…' : 'Asignar esta mesa' }}
                </button>
              </div>
            </section>
          } @else if (u.perfil === 'APODERADO') {
            <section class="asignacion" aria-labelledby="asig-concejos">
              <h3 id="asig-concejos">Concejos asignados <span class="insignia">{{ seleccionConcejos().size }} de {{ usuarios.concejos().length }}</span></h3>
              <p class="suave">Podrá enviar datos de todas las mesas de estos concejos.</p>
              <label class="campo">
                <span class="visualmente-oculto">Buscar concejo</span>
                <input type="search" name="filtro-concejos" placeholder="Buscar concejo" autocomplete="off" [value]="filtroConcejos()" (input)="filtroConcejos.set($any($event.target).value)" />
              </label>
              <ul class="lista-seleccion rejilla" aria-label="Concejos">
                @for (c of concejosVisibles(); track c.ine) {
                  <li>
                    <label class="opcion" [class.marcada]="seleccionConcejos().has(c.ine)">
                      <input type="checkbox" [checked]="seleccionConcejos().has(c.ine)" (change)="alternarConcejo(c.ine)" [disabled]="ocupadoAsig()" />
                      <span class="opcion-texto">{{ c.nombre }} <small class="suave">{{ c.mesas }} mesas</small></span>
                    </label>
                  </li>
                } @empty {
                  <li class="suave vacio-texto">Ningún concejo coincide.</li>
                }
              </ul>
              @if (errorAsig(); as e) { <p class="error" role="alert">{{ e }}</p> }
              @if (avisoAsig(); as a) { <p class="ok-texto" role="status">{{ a }}</p> }
              <div class="acciones">
                <button type="button" class="boton primario" (click)="guardarConcejos()" [disabled]="ocupadoAsig()">
                  {{ ocupadoAsig() ? 'Guardando…' : 'Guardar concejos' }}
                </button>
              </div>
            </section>
          } @else if (u.perfil === 'COORDINADOR_ZONA' && sesion.esCentral()) {
            <section class="asignacion" aria-labelledby="asig-zonas">
              <h3 id="asig-zonas">Zonas asignadas <span class="insignia">{{ seleccionZonas().size }} de {{ zonasServicio.zonas().length }}</span></h3>
              <p class="suave">Verá y gestionará solo las mesas de los concejos de estas zonas.</p>
              <ul class="lista-seleccion rejilla" aria-label="Zonas">
                @for (z of zonasServicio.zonas(); track z.id) {
                  <li>
                    <label class="opcion" [class.marcada]="seleccionZonas().has(z.id)">
                      <input type="checkbox" [checked]="seleccionZonas().has(z.id)" (change)="alternarZona(z.id)" [disabled]="ocupadoAsig()" />
                      <span class="opcion-texto">{{ z.nombre }} <small class="suave">{{ z.mesas }} mesas</small></span>
                    </label>
                  </li>
                } @empty {
                  <li class="suave vacio-texto">No hay zonas definidas.</li>
                }
              </ul>
              @if (errorAsig(); as e) { <p class="error" role="alert">{{ e }}</p> }
              @if (avisoAsig(); as a) { <p class="ok-texto" role="status">{{ a }}</p> }
              <div class="acciones">
                <button type="button" class="boton primario" (click)="guardarZonas()" [disabled]="ocupadoAsig()">
                  {{ ocupadoAsig() ? 'Guardando…' : 'Guardar zonas' }}
                </button>
              </div>
            </section>
          }
        } @else {
          <p class="suave">Al crear el usuario podrás asignarle {{ datos().perfil === 'APODERADO' ? 'concejos' : datos().perfil === 'COORDINADOR_ZONA' ? 'zonas' : 'mesas' }}.</p>
        }
      </div>
    </div>
  `,
})
export class UsuarioFicha implements OnInit, OnDestroy {
  readonly usuario = input<Usuario | null>(null);
  /** Elemento que abrió el diálogo, para devolverle el foco al cerrar. */
  readonly abridor = input<HTMLElement | null>(null);
  readonly cerrar = output<void>();

  protected readonly usuarios = inject(UsuariosServicio);
  protected readonly sesion = inject(Sesion);
  protected readonly zonasServicio = inject(ZonasServicio);
  private readonly el = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly actual = signal<Usuario | null>(null);
  protected readonly datos = signal<DatosNuevo>(datosVacios());
  protected readonly activo = signal(true);
  protected readonly intentado = signal(false);
  protected readonly ocupado = signal(false);
  protected readonly errorDatos = signal<string | null>(null);
  protected readonly avisoDatos = signal<string | null>(null);

  protected readonly clave = signal<Clave | null>(null);
  protected readonly copiado = signal(false);
  protected readonly confirmando = signal(false);
  protected readonly errorClave = signal<string | null>(null);

  // Asignación
  protected readonly ocupadoAsig = signal(false);
  protected readonly errorAsig = signal<string | null>(null);
  protected readonly avisoAsig = signal<string | null>(null);
  /** Mesa marcada en la lista (aún sin asignar). */
  protected readonly elegida = signal<string | null>(null);
  protected readonly concejoMesas = signal('');
  protected readonly mesasConcejo = signal<MesaAsignable[]>([]);
  protected readonly cargandoMesas = signal(false);
  protected readonly filtroMesas = signal('');
  protected readonly seleccionConcejos = signal<ReadonlySet<string>>(new Set());
  protected readonly filtroConcejos = signal('');
  protected readonly seleccionZonas = signal<ReadonlySet<number>>(new Set());

  protected readonly errores = computed(() => validarDatos(this.datos(), !this.actual()));
  protected readonly nombreTitulo = computed(() => nombreCompleto(this.actual() ?? { nombre: '', apellidos: '' }) || this.actual()?.usuario || '');
  protected readonly textoPerfil = computed(() => TEXTO_PERFIL[this.actual()?.perfil ?? 'INTERVENTOR']);
  protected readonly estado = computed(() => estadoUsuario({ activo: this.activo(), debeCambiarPassword: this.actual()?.debeCambiarPassword ?? false }));
  protected readonly textoEstado = computed(() => TEXTO_ESTADO[this.estado()]);

  protected readonly lugar = lugarMesa;
  protected readonly mesaActual = computed<MesaDeUsuario | null>(() => {
    const u = this.actual();
    return u?.mesa ?? u?.mesas?.[0] ?? null;
  });
  protected readonly mesasVisibles = computed(() => {
    const q = normalizar(this.filtroMesas().trim());
    const todas = this.mesasConcejo();
    if (!q) return todas;
    return todas.filter((m) => normalizar(`${m.codigo} ${m.colegio} ${m.localidad ?? ''}`).includes(q));
  });
  protected readonly concejosVisibles = computed(() => {
    const q = normalizar(this.filtroConcejos().trim());
    const todos = this.usuarios.concejos();
    return q ? todos.filter((c) => normalizar(c.nombre).includes(q)) : todos;
  });

  ngOnInit(): void {
    document.body.classList.add('con-dialogo');
    this.abrirUsuario(this.usuario());
    void this.usuarios.cargarConcejos();
    if (this.sesion.esCentral()) void this.zonasServicio.cargarSiHaceFalta();
    this.enfocar();
  }

  ngOnDestroy(): void {
    document.body.classList.remove('con-dialogo');
    const a = this.abridor();
    if (a && a.isConnected) a.focus();
  }

  protected err(campo: CampoDato): string | null {
    return this.intentado() ? (this.errores()[campo] ?? null) : null;
  }

  protected cambiar(campo: CampoDato, valor: string): void {
    this.datos.update((d) => ({ ...d, [campo]: valor }));
    this.avisoDatos.set(null);
  }

  protected cambiarPerfil(p: DatosNuevo['perfil']): void {
    this.datos.update((d) => ({ ...d, perfil: p }));
  }

  private abrirUsuario(u: Usuario | null): void {
    this.actual.set(u);
    if (u) {
      this.datos.set({ ...datosVacios(), ...datosDe(u), usuario: u.usuario, perfil: u.perfil === 'APODERADO' || u.perfil === 'COORDINADOR_ZONA' ? u.perfil : 'INTERVENTOR' });
      this.activo.set(u.activo);
      this.seleccionConcejos.set(new Set(u.concejos.map((c) => c.ine)));
      this.seleccionZonas.set(new Set((u.zonas ?? []).map((z) => z.id)));
    }
  }

  private enfocar(): void {
    setTimeout(() => {
      const raiz = this.el.nativeElement;
      raiz.querySelector<HTMLElement>(this.actual() ? 'input[name="nombre"]' : 'input[name="usuario"]')?.focus();
    });
  }

  protected cerrarFicha(): void {
    if (this.ocupado() || this.ocupadoAsig()) return;
    this.cerrar.emit();
  }

  /** Escape cierra; Tab no sale del diálogo. */
  protected teclas(ev: KeyboardEvent): void {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      this.cerrarFicha();
      return;
    }
    if (ev.key !== 'Tab') return;
    const foco = [
      ...this.el.nativeElement.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'),
    ].filter((e) => !(e as HTMLInputElement).disabled && e.offsetParent !== null);
    if (!foco.length) return;
    const primero = foco[0];
    const ultimo = foco[foco.length - 1];
    const activo = document.activeElement;
    if (ev.shiftKey && activo === primero) {
      ev.preventDefault();
      ultimo.focus();
    } else if (!ev.shiftKey && activo === ultimo) {
      ev.preventDefault();
      primero.focus();
    }
  }

  // --- Datos personales ---

  protected async guardar(): Promise<void> {
    if (this.ocupado()) return;
    this.intentado.set(true);
    this.errorDatos.set(null);
    this.avisoDatos.set(null);
    if (Object.keys(this.errores()).length) return;
    this.ocupado.set(true);
    try {
      const u = this.actual();
      if (u) {
        const r = await this.usuarios.guardarDatos(u.id, this.datos(), this.activo());
        this.actual.set(r);
        this.avisoDatos.set('Datos guardados.');
      } else {
        const r = await this.usuarios.crear(this.datos());
        this.abrirUsuario(r.usuario);
        this.intentado.set(false);
        this.mostrarClave(r.usuario, r.passwordTemporal);
        this.enfocar();
      }
    } catch (e) {
      this.errorDatos.set(mensajeDeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }

  // --- Contraseña ---

  protected pedirConfirmacion(): void {
    this.errorClave.set(null);
    this.confirmando.set(true);
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.confirmacion button')?.focus());
  }

  protected async reenviar(): Promise<void> {
    const u = this.actual();
    if (!u || this.ocupado()) return;
    this.ocupado.set(true);
    this.errorClave.set(null);
    try {
      const valor = await this.usuarios.reenviarPassword(u.id);
      const nuevo = { ...u, debeCambiarPassword: true };
      this.actual.set(nuevo);
      this.confirmando.set(false);
      this.mostrarClave(nuevo, valor);
    } catch (e) {
      this.errorClave.set(mensajeDeError(e));
    } finally {
      this.ocupado.set(false);
    }
  }

  private mostrarClave(u: Usuario, valor: string): void {
    this.copiado.set(false);
    // El teléfono recién editado (sin guardar) no cuenta: se usa el que tiene el usuario en el servidor.
    this.clave.set({ valor, usuario: u.usuario, nombre: u.nombre, telefono: u.telefono });
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>('.clave-caja')?.scrollIntoView?.({ block: 'nearest' }));
  }

  protected enlaceWa(c: Clave): string | null {
    return enlaceWhatsapp(c.telefono, c.nombre, c.usuario, c.valor);
  }

  protected enlaceTel(c: Clave): string | null {
    return enlaceTelefono(c.telefono);
  }

  protected async copiar(valor: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(valor);
      this.copiado.set(true);
    } catch {
      this.copiado.set(false);
      this.errorClave.set('No se pudo copiar automáticamente: selecciona la contraseña y cópiala a mano.');
    }
  }

  // --- Mesas (interventor) ---

  protected async elegirConcejoMesas(ine: string): Promise<void> {
    this.concejoMesas.set(ine);
    this.mesasConcejo.set([]);
    this.filtroMesas.set('');
    if (!ine) return;
    this.cargandoMesas.set(true);
    this.errorAsig.set(null);
    try {
      const mesas = await this.usuarios.mesasDeConcejo(ine);
      if (this.concejoMesas() !== ine) return;
      this.mesasConcejo.set(mesas);
    } catch (e) {
      this.errorAsig.set(mensajeDeError(e));
    } finally {
      this.cargandoMesas.set(false);
    }
  }

  protected elegirMesa(codigo: string): void {
    this.avisoAsig.set(null);
    this.elegida.set(codigo);
  }

  /** Nombres de otros usuarios que ya tienen la mesa (no se cuenta al que se edita). */
  protected otrosAsignados(m: MesaAsignable): string {
    const yo = this.actual()?.id;
    return m.asignadoA
      .filter((a) => a.id !== yo)
      .map((a) => nombreCompleto(a) || a.usuario)
      .join(', ');
  }

  protected async asignarMesa(): Promise<void> {
    const codigo = this.elegida();
    if (!codigo) return;
    await this.guardarAsignacion((id) => this.usuarios.asignarMesa(id, codigo), 'Mesa asignada.');
    if (!this.errorAsig()) this.elegida.set(null);
  }

  protected async quitarMesa(): Promise<void> {
    await this.guardarAsignacion((id) => this.usuarios.asignarMesa(id, null), 'Mesa quitada.');
  }

  // --- Concejos (apoderado) ---

  protected alternarConcejo(ine: string): void {
    this.avisoAsig.set(null);
    this.seleccionConcejos.update((s) => {
      const n = new Set(s);
      if (!n.delete(ine)) n.add(ine);
      return n;
    });
  }

  protected async guardarConcejos(): Promise<void> {
    await this.guardarAsignacion((id) => this.usuarios.guardarConcejos(id, [...this.seleccionConcejos()].sort()), 'Concejos guardados.');
  }

  // --- Zonas (coordinador de zona) ---

  protected alternarZona(id: number): void {
    this.avisoAsig.set(null);
    this.seleccionZonas.update((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  }

  protected async guardarZonas(): Promise<void> {
    await this.guardarAsignacion((id) => this.usuarios.guardarZonas(id, [...this.seleccionZonas()].sort((a, b) => a - b)), 'Zonas guardadas.');
  }

  private async guardarAsignacion(operacion: (id: number) => Promise<Usuario>, aviso: string): Promise<void> {
    const u = this.actual();
    if (!u || this.ocupadoAsig()) return;
    this.ocupadoAsig.set(true);
    this.errorAsig.set(null);
    this.avisoAsig.set(null);
    try {
      const r = await operacion(u.id);
      this.actual.set(r);
      this.avisoAsig.set(aviso);
      // Refresca el "ya asignada a" de la lista de mesas abierta.
      if (r.perfil === 'INTERVENTOR' && this.concejoMesas()) {
        const ine = this.concejoMesas();
        this.mesasConcejo.set(await this.usuarios.mesasDeConcejo(ine).catch(() => this.mesasConcejo()));
      }
    } catch (e) {
      this.errorAsig.set(mensajeDeError(e));
    } finally {
      this.ocupadoAsig.set(false);
    }
  }
}
