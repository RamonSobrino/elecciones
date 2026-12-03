/**
 * Configuración de producción (es la que usa `npm run build`).
 * Cambia estas URLs por la del servidor real antes de generar el APK.
 */
export const environment = {
  produccion: true,
  /** URL del servidor cuando la app se abre en un navegador. */
  urlServidorNavegador: 'https://CAMBIAR-servidor.interventores.example',
  /** URL(s) del servidor dentro de la app Android (WebView de Capacitor), separadas por comas por prioridad. */
  urlsServidorNativo: 'https://CAMBIAR-servidor.interventores.example',
  sufijoApiNativo: '',
};
