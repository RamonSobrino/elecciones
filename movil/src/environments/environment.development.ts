/** Configuración de desarrollo (`npm start` y `npm run build:dev`). Sustituye a environment.ts. */
export const environment = {
  produccion: false,
  /** Navegador en el mismo ordenador que el servidor. */
  urlServidorNavegador: 'http://localhost:8080',
  /** Emulador Android: 10.0.2.2 es el ordenador anfitrión. En un móvil real usa la IP de tu ordenador. */
  urlsServidorNativo: 'http://10.0.2.2:8080',
  sufijoApiNativo: '',
};
