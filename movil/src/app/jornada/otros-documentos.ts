import { Component, input, signal } from '@angular/core';
import { FotoActaComponente } from '../actas/foto-acta';
import { Mesa } from '../dominio/modelos';
import { LIMITE_DESCRIPCION_DOCUMENTO } from './modelos-jornada';

/** «Otros documentos»: fotos tipo OTRO con una descripción obligatoria que viaja con cada foto. */
@Component({
  selector: 'app-otros-documentos',
  imports: [FotoActaComponente],
  template: `
    <section class="tarjeta" aria-labelledby="otros-titulo">
      <h2 id="otros-titulo">Otros documentos</h2>
      <p class="suave">Fotos de cualquier otro papel de la mesa (certificaciones, reclamaciones, hojas sueltas).</p>
      <label for="desc-documento">Qué documento es</label>
      <input id="desc-documento" autocomplete="off" [attr.maxlength]="limite" [value]="descripcion()"
             (input)="descripcion.set($any($event.target).value)" />
      <app-foto-acta [mesa]="mesa().codigo" tipo="OTRO" titulo="" objeto="del documento" [descripcion]="descripcion()"
                     [impedimento]="descripcion().trim() ? '' : 'Escribe qué documento es antes de hacer la foto.'"
                     [enServidor]="mesa().actas?.['OTRO'] ?? 0" />
    </section>
  `,
})
export class OtrosDocumentos {
  readonly mesa = input.required<Mesa>();
  protected readonly limite = LIMITE_DESCRIPCION_DOCUMENTO;
  protected readonly descripcion = signal('');
}
