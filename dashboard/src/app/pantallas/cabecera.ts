import { Component, computed, inject, output } from '@angular/core';
import { formatoNumero, formatoPorcentaje, horaLocal, participacion, progresoEscrutinio } from '../nucleo/calculos';
import { PanelServicio } from '../nucleo/panel.servicio';
import { Sesion } from '../nucleo/sesion';

@Component({
  selector: 'app-cabecera',
  template: `
    <header class="cabecera">
      <div class="cabecera-titulo">
        <h1>Elecciones Asturias</h1>
        <span class="suave">{{ subtitulo() }}</span>
      </div>

      @if (datos(); as d) {
        <div class="indicadores">
          <div class="indicador">
            <span class="indicador-nombre">Escrutado</span>
            <strong class="indicador-valor">{{ d.pctMesas }}</strong>
            <span class="indicador-detalle">{{ d.mesasTexto }} mesas · {{ d.pctCenso }} del censo</span>
          </div>
          <div class="indicador">
            <span class="indicador-nombre">Participación 14 h</span>
            <strong class="indicador-valor">{{ d.p14 }}</strong>
            <span class="indicador-detalle">{{ d.p14mesas }}</span>
          </div>
          <div class="indicador">
            <span class="indicador-nombre">Participación 18 h</span>
            <strong class="indicador-valor">{{ d.p18 }}</strong>
            <span class="indicador-detalle">{{ d.p18mesas }}</span>
          </div>
        </div>
      }

      <div class="cabecera-estado">
        <span class="conexion" role="status" [class]="clase()">
          <span class="punto"></span>{{ panel.conexion() }}
        </span>
        @if (panel.ultimaActualizacion(); as f) {
          <span class="suave">Actualizado {{ hora(f) }}</span>
        }
        <button class="boton" type="button" (click)="salir.emit()">Salir</button>
      </div>
    </header>
  `,
})
export class Cabecera {
  protected readonly panel = inject(PanelServicio);
  protected readonly sesion = inject(Sesion);
  readonly salir = output<void>();

  protected readonly hora = horaLocal;

  protected readonly subtitulo = computed(() => {
    const n = this.sesion.nombre();
    return n && n.trim().toLowerCase() !== 'coordinación' ? `Coordinación · ${n}` : 'Coordinación';
  });

  protected readonly clase = computed(() => {
    switch (this.panel.conexion()) {
      case 'en directo':
        return 'ok';
      case 'reconectando':
        return 'aviso';
      default:
        return 'error';
    }
  });

  protected readonly datos = computed(() => {
    const a = this.panel.panel()?.asturias;
    if (!a) return null;
    const p = progresoEscrutinio(a);
    const p14 = participacion(a, 14);
    const p18 = participacion(a, 18);
    const texto = (v: number | null) => (v === null ? '—' : formatoPorcentaje(v));
    return {
      pctMesas: formatoPorcentaje(p.pctMesas),
      pctCenso: formatoPorcentaje(p.pctCenso),
      mesasTexto: `${formatoNumero(p.mesas)} de ${formatoNumero(p.mesasTotal)}`,
      p14: texto(p14.pct),
      p14mesas: `${formatoNumero(p14.mesas)} de ${formatoNumero(p14.mesasTotal)} mesas`,
      p18: texto(p18.pct),
      p18mesas: `${formatoNumero(p18.mesas)} de ${formatoNumero(p18.mesasTotal)} mesas`,
    };
  });
}
