import { Component, computed, inject, output } from '@angular/core';
import { formatoNumero, formatoPorcentaje, horaLocal, participaciones, progresoEscrutinio, progresoMunicipal } from '../nucleo/calculos';
import { claseDiferencia, flechaDiferencia, textoDiferencia, ultimaComparativa } from '../nucleo/jornada';
import { PanelServicio } from '../nucleo/panel.servicio';
import { Sesion } from '../nucleo/sesion';

@Component({
  selector: 'app-cabecera',
  template: `
    <header class="cabecera">
      <div class="cabecera-titulo">
        <h1>Elecciones Asturias</h1>
        <span class="suave" data-ambito>{{ subtitulo() }}</span>
      </div>

      @if (datos(); as d) {
        <div class="indicadores">
          <div class="indicador">
            <span class="indicador-nombre">Escrutado autonómico</span>
            <strong class="indicador-valor">{{ d.pctMesas }}</strong>
            <span class="indicador-detalle">{{ d.mesasTexto }} mesas · {{ d.pctCenso }} del censo</span>
          </div>
          <div class="indicador">
            <span class="indicador-nombre">Municipal</span>
            <strong class="indicador-valor">{{ d.pctMunicipal }}</strong>
            <span class="indicador-detalle">{{ d.mesasMunicipalTexto }} mesas · {{ d.pctCensoMunicipal }} del censo</span>
          </div>
          @if (d.comparativa; as c) {
            <div class="indicador">
              <span class="indicador-nombre">Participación vs {{ c.eleccion }}</span>
              <strong class="indicador-valor dif" [class]="'dif ' + c.clase"><span aria-hidden="true">{{ c.flecha }}</span> {{ c.texto }}</strong>
              <span class="indicador-detalle">{{ c.hora.toUpperCase() === 'FINAL' ? 'al cierre' : 'a las ' + c.hora }}, mismas mesas y concejos</span>
            </div>
          }
          <div class="participaciones">
            @for (h of d.horas; track h.hora) {
              <div class="indicador">
                <span class="indicador-nombre">Participación {{ h.hora }} h</span>
                <strong class="indicador-valor">{{ h.pct }}</strong>
                <span class="indicador-detalle">{{ h.mesas }}</span>
              </div>
            }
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

  /** «Coordinación central» o «Coordinación de zona: Gijón», y el nombre del usuario si aporta algo. */
  protected readonly subtitulo = computed(() => {
    const n = this.sesion.nombre();
    const ambito = this.sesion.ambito();
    return n && n.trim().toLowerCase() !== 'coordinación' ? `${ambito} · ${n}` : ambito;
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
    const mun = progresoMunicipal(a);
    const texto = (v: number | null) => (v === null ? '—' : formatoPorcentaje(v));
    const dif = ultimaComparativa(a.comparativa);
    const textoDif = textoDiferencia(dif?.diferencia);
    return {
      comparativa: dif && textoDif ? { eleccion: a.comparativa?.eleccion ?? '2023', hora: dif.texto, texto: textoDif, flecha: flechaDiferencia(dif.diferencia), clase: claseDiferencia(dif.diferencia) } : null,
      pctMesas: formatoPorcentaje(p.pctMesas),
      pctCenso: formatoPorcentaje(p.pctCenso),
      mesasTexto: `${formatoNumero(p.mesas)} de ${formatoNumero(p.mesasTotal)}`,
      pctMunicipal: formatoPorcentaje(mun.pctMesas),
      pctCensoMunicipal: formatoPorcentaje(mun.pctCenso),
      mesasMunicipalTexto: `${formatoNumero(mun.mesas)} de ${formatoNumero(mun.mesasTotal)}`,
      horas: participaciones(a).map((h) => ({
        hora: h.hora,
        pct: texto(h.datos.pct),
        mesas: `${formatoNumero(h.datos.mesas)} de ${formatoNumero(h.datos.mesasTotal)} mesas`,
      })),
    };
  });
}
