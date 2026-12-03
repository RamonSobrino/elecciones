/**
 * Configuración del entorno de prueba general (`npm run build:prueba`).
 * La web se sirve desde el mismo origen que la API (nginx hace de proxy en /api), y la app Android
 * usa la URL pública. El marcador __URL_PUBLICA__ lo sustituye el Dockerfile (argumento URL_PUBLICA).
 */
export const environment = {
  produccion: true,
  /** Navegador: mismo origen, nginx reenvía /api al servidor. */
  urlServidorNavegador: '/api',
  /** App Android: URL pública del despliegue + /api (p. ej. http://192.168.1.129:8099/api). */
  urlServidorNativo: '__URL_PUBLICA__/api',
};
