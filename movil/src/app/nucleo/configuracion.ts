import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';

/** URL base del servidor según estemos en navegador o dentro de la app Android. */
export function urlServidor(): string {
  const url = Capacitor.isNativePlatform() ? environment.urlServidorNativo : environment.urlServidorNavegador;
  return url.replace(/\/+$/, '');
}
