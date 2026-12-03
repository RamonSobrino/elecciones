import { Capacitor } from '@capacitor/core';
import { environment } from '../../environments/environment';
import { selectorServidor } from './servidor-activo';

/** URL base de la API: en navegador la fija el entorno; en la app Android, el servidor activo (ver SelectorServidor). */
export function urlServidor(): string {
  const url = Capacitor.isNativePlatform()
    ? selectorServidor.base()
    : environment.urlServidorNavegador;
  return url.replace(/\/+$/, '');
}
