import { signal } from '@angular/core';
import { environment } from '../../environments/environment';
import { SelectorServidor, etiquetaServidor, parsearUrls } from './selector-servidor';

function almacenLocal() {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/** Servidor activo de la app nativa (en navegador no se usa: va por /api del mismo origen). */
export const selectorServidor = new SelectorServidor(
  parsearUrls(environment.urlsServidorNativo, environment.sufijoApiNativo),
  undefined,
  almacenLocal(),
);

/** Etiqueta del servidor activo ("red local" o el nombre del host), para mostrarla en la app. */
export const etiquetaActiva = signal(etiquetaServidor(selectorServidor.base()));
/** Hay más de una candidata (si no, no hay nada que elegir). */
export const hayVariosServidores = selectorServidor.candidatas.length > 1;
selectorServidor.alCambiar = (b) => etiquetaActiva.set(etiquetaServidor(b));
