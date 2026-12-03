import { Component, computed, input } from '@angular/core';
import { Candidatura, Circunscripcion } from '../modelo';
import {
  filasResultado,
  formatoNumero,
  formatoPorcentaje,
  progresoEscrutinio,
  votosValidos,
} from '../nucleo/calculos';
import { colorCandidatura } from '../nucleo/colores';

@Component({
  selector: 'app-tarjetas',
  template: `
    <div class="rejilla-tarjetas">
      @for (c of vistas(); track c.nombre) {
        <section class="tarjeta">
          <header class="tarjeta-titulo">
            <h2>{{ c.nombre }}</h2>
            <span class="insignia">{{ c.enJuego }} escaños</span>
          </header>

          <div class="fichas" [attr.aria-label]="'Escaños de ' + c.nombre">
            @for (f of c.fichas; track f.siglas) {
              <span class="ficha" [style.background]="f.color" [title]="f.siglas + ': ' + f.escanos">
                {{ f.siglas }} {{ f.escanos }}
              </span>
            }
            @if (c.sinAsignar > 0) {
              <span class="ficha vacia">{{ c.sinAsignar }} sin repartir</span>
            }
          </div>
          <div class="barra-escanos" aria-hidden="true">
            @for (f of c.fichas; track f.siglas) {
              <span [style.flex-grow]="f.escanos" [style.background]="f.color"></span>
            }
            <span [style.flex-grow]="c.sinAsignar" class="vacio"></span>
          </div>

          <div class="tabla-scroll"><table class="tabla compacta">
            <thead>
              <tr><th>Candidatura</th><th class="num">Votos</th><th class="num">%</th><th class="num">Esc.</th></tr>
            </thead>
            <tbody>
              @for (f of c.filas; track f.siglas) {
                <tr [class.apagada]="!f.supera">
                  <td><span class="muestra" [style.background]="f.color"></span>{{ f.siglas }}
                    @if (!f.supera) { <span class="etiqueta" title="No supera la barrera">bajo {{ c.barrera }}</span> }
                  </td>
                  <td class="num">{{ f.votosTexto }}</td>
                  <td class="num">{{ f.pctTexto }}</td>
                  <td class="num">{{ f.escanos }}</td>
                </tr>
              }
              <tr class="tenue">
                <td>Blancos</td><td class="num">{{ c.blancos }}</td><td class="num">{{ c.pctBlancos }}</td><td></td>
              </tr>
            </tbody>
          </table></div>

          <p class="suave pie">
            {{ c.escrutado }} escrutado · {{ c.mesas }} mesas · barrera {{ c.barrera }} % ({{ c.votosBarrera }} votos)
          </p>
          <p class="reparto">{{ c.ultimo }}</p>
        </section>
      }
    </div>
  `,
})
export class Tarjetas {
  readonly circunscripciones = input.required<Circunscripcion[]>();
  readonly candidaturas = input.required<Candidatura[]>();

  protected readonly vistas = computed(() =>
    this.circunscripciones().map((c) => {
      const filas = filasResultado(c, this.candidaturas(), c.reparto?.escanos);
      const supera = new Set(c.reparto?.superanBarrera ?? []);
      const validos = votosValidos(c);
      const repartidos = filas.reduce((a, f) => a + f.escanos, 0);
      const p = progresoEscrutinio(c);
      const ult = c.reparto?.ultimoEscano;
      const sig = c.reparto?.siguiente;
      let ultimo = 'Último escaño: pendiente de votos';
      if (ult) {
        ultimo = `Último escaño: ${ult.siglas}`;
        if (sig) ultimo += ` · Siguiente: ${sig.siglas}, a ${formatoNumero(Math.ceil(sig.votosQueFaltan ?? 0))} votos`;
      }
      return {
        nombre: c.nombre,
        enJuego: c.escanosEnJuego,
        barrera: c.barrera.toLocaleString('es-ES'),
        votosBarrera: formatoNumero(Math.ceil(c.reparto?.votosBarrera ?? 0)),
        sinAsignar: Math.max(0, c.escanosEnJuego - repartidos),
        fichas: filas.filter((f) => f.escanos > 0).map((f) => ({ ...f, color: colorCandidatura(f.siglas) })),
        filas: filas.map((f) => ({
          ...f,
          color: colorCandidatura(f.siglas),
          // Sin votos todavía nadie "falla" la barrera.
          supera: validos === 0 || supera.has(f.siglas),
          votosTexto: formatoNumero(f.votos),
          pctTexto: formatoPorcentaje(f.pct),
        })),
        blancos: formatoNumero(c.blancos),
        pctBlancos: formatoPorcentaje(validos > 0 ? (100 * c.blancos) / validos : 0),
        escrutado: formatoPorcentaje(p.pctMesas),
        mesas: `${formatoNumero(p.mesas)}/${formatoNumero(p.mesasTotal)}`,
        ultimo,
      };
    }),
  );
}
