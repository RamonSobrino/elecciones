import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, provideAppInitializer, inject, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { ALMACEN_ENVIOS } from './envios/almacen-envios';
import { AlmacenIndexedDb } from './envios/almacen-indexeddb';
import { CANAL_ENVIO } from './envios/canal-envio';
import { CanalHttp } from './envios/canal-http';
import { interceptorServidor } from './nucleo/interceptor-servidor';
import { DisparadoresCola } from './envios/disparadores-cola';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation()),
    provideHttpClient(withInterceptors([interceptorServidor])),
    { provide: ALMACEN_ENVIOS, useClass: AlmacenIndexedDb },
    // Para cambiar el canal de salida (p. ej. una pasarela hacia Kafka) basta con sustituir esta línea.
    { provide: CANAL_ENVIO, useExisting: CanalHttp },
    provideAppInitializer(() => void inject(DisparadoresCola).arrancar()),
  ],
};
