# App móvil del interventor

App Angular 22 (standalone, SCSS, sin SSR) empaquetada para Android con Capacitor 8. Los interventores
entran, ven su mesa y envían participación (12, 14, 16 y 18 h) y los dos escrutinios (autonómico y municipal),
incluso sin cobertura. También sirve al perfil **apoderado**, que en lugar de una mesa ve sus concejos y envía datos
de cualquiera de sus mesas.

Capacitor 9 exige Node 24; con Node 22 se usa Capacitor 8.6.3 (versiones exactas en `package.json`).

## Arrancar en el navegador

```bash
# 1. Servidor (otra terminal): usuarios demo ana/clave-ana, luis/clave-luis
cd ../servidor && mvn spring-boot:run -Dspring-boot.run.profiles=dev
# 2. App
npm install
npm start            # http://localhost:4200, apunta a http://localhost:8080
npm test             # pruebas unitarias (Vitest + jsdom), no interactivo
npm run build        # compilación de producción en dist/movil
```

El navegador exige CORS: el perfil `dev` del servidor ya permite `http://localhost:4200`.
En otros entornos, define en el servidor `CORS_ORIGENES` (orígenes separados por comas). Sin cobertura, la web
solo funciona con las páginas ya cargadas; el APK lleva todo dentro y no tiene ese límite.

## URL del servidor

Está en `src/environments/`:

| Fichero | Uso | Navegador | App Android |
|---|---|---|---|
| `environment.development.ts` | `npm start`, `npm run build:dev`, `npm run sync:dev` | `http://localhost:8080` | `http://10.0.2.2:8080` (emulador) |
| `environment.ts` | `npm run build`, `npm run sync` (producción) | `urlServidorNavegador` | `urlServidorNativo` |

Antes de generar el APK real cambia en `environment.ts` los dos `CAMBIAR-servidor...` por la URL https del servidor.
En un móvil físico en desarrollo, usa en `environment.development.ts` la IP de tu ordenador (p. ej. `http://192.168.1.20:8080`).
La app Android empaquetada hace las peticiones con origen `https://localhost` (`http://localhost` en versiones antiguas),
por lo que el servidor debe incluirlo en `CORS_ORIGENES` (el perfil `dev` ya lo hace).

## Generar el APK (ordenador con Android Studio)

El proyecto `android/` ya está generado y sincronizado (en este entorno no hay SDK de Android, no se ha compilado el APK).

```bash
npm install
npm run sync:dev     # desarrollo: build de desarrollo + cap sync, con http permitido
# o
npm run sync         # producción: build de producción + cap sync (solo https)
npx cap open android # abre Android Studio -> Build > Build APK(s), o Run en el emulador
```

Texto en claro (http): `android/app/src/debug/AndroidManifest.xml` activa `usesCleartextTraffic` **solo en compilaciones debug**,
y `CAP_DEV=1` (lo pone `sync:dev`) activa `allowMixedContent` en el WebView. La compilación release no lo incluye: solo admite https.
Para el APK de jornada, usa `npm run sync` y compila en release firmado.

## Cómo funciona sin cobertura

1. Al confirmar un envío se **guarda primero en el móvil** (IndexedDB, `AlmacenIndexedDb`, tras la interfaz `AlmacenEnvios`)
   con un `uuidCliente` (`crypto.randomUUID()`), `creadoEnMovil` y estado `pendiente`. No se pierde aunque se cierre la app.
2. `ColaEnvios` reintenta los pendientes, de uno en uno y en orden de creación. `DisparadoresCola` la activa al arrancar, al volver la red
   (`@capacitor/network` y evento `online`), al volver la app a primer plano (`@capacitor/app` / `visibilitychange`),
   cada 60 s y con el botón "Reintentar ahora" (que ignora la espera).
3. Respuestas del canal:
   - `201`/`200` (duplicado) -> **enviado** (con versión si viene).
   - `202` -> **aceptado, procesando**; la cola consulta `GET /envios/{uuid}/estado` en cada pasada y lo pasa a enviado (`GUARDADO`) o rechazado (`RECHAZADO`). Un 404 en esa consulta (endpoint aún inexistente) se tolera.
   - `400/403/404/409/422` -> **rechazado** con los mensajes de `{"errores":[...]}`; no se reintenta (se puede enviar de nuevo corregido: nuevo uuid, el servidor lo guarda como nueva versión).
   - `401` -> sigue pendiente y se pide volver a entrar (se conserva todo).
   - Sin red, `5xx` (incl. 503), 408, 429 -> sigue pendiente, con espera exponencial 2 s, 4 s, 8 s... tope 5 min; el resto de la cola espera para respetar el orden.
4. La sesión (token y nombre) y la última respuesta de `/mis-mesas` se guardan en local: con sesión y sin red se entra igualmente.

Las reglas de validación (`ValidadorEnvio`, `src/app/dominio`) son las del servidor y se comprueban antes de guardar.

### Constitución de la mesa, incidencias y otros documentos

Van por una cola hermana, `ColaOperaciones` (`src/app/jornada/`, IndexedDB `interventores-jornada`), con la misma
filosofía que la de envíos: se guarda en local con su `uuidCliente`, se envía de uno en uno y en orden (`POST /constitucion`,
`POST /incidencias`, síncronos, 201/200 = enviado) y se reintenta con el mismo uuid y espera exponencial. 4xx (409 incluido,
dato fijado por coordinación) es definitivo y se ve el motivo; 401 conserva todo y pide volver a entrar.
Las fotos (`CONSTITUCION`, `INCIDENCIA` con el uuid de la incidencia y `OTRO` con descripción) reutilizan `ColaFotos`:
la foto de una incidencia espera a que la incidencia esté enviada y, si el servidor responde 404/422 porque aún no existe,
reintenta (hasta 8 veces). `GET /mis-incidencias` se refresca al abrir la tarjeta, al recuperar la conexión y tras cada envío.

## El canal de envío (`CanalEnvio`)

```ts
interface CanalEnvio {
  enviar(envio: Envio): Promise<RespuestaCanal>;
  consultarEstado?(uuidCliente: string): Promise<RespuestaCanal>; // opcional, para canales asíncronos
}
```

La cola y las pantallas solo conocen la interfaz (token `CANAL_ENVIO`). Hoy se inyecta `CanalHttp` (POST `/envios`) en `src/app/app.config.ts`.
Para pasar a una pasarela hacia Kafka (u otra cola asíncrona) basta con crear otra clase que implemente `CanalEnvio`
(traduciendo "mensaje aceptado" a `{resultado:'aceptado'}` y la confirmación a `consultarEstado`) y cambiar el `useExisting`
de `CANAL_ENVIO`. El `uuidCliente` sirve de clave de idempotencia en cualquier canal.

## Estructura

- `src/app/dominio`: modelos y `ValidadorEnvio` (puro) con pruebas.
- `src/app/envios`: `CanalEnvio`, `CanalHttp`, `AlmacenEnvios` (IndexedDB y memoria), `ColaEnvios` con pruebas, `DisparadoresCola`.
- `src/app/nucleo`: sesión, llamadas de lectura al servidor, configuración.
- `src/app/pantallas`: Entrar, Cambiar contraseña (obligatoria con clave temporal), Mi mesa, Mis concejos y Mesas del
  concejo (apoderado), Participación 12/14/16/18, Escrutinio autonómico y municipal, Enviados.
- `src/app/jornada`: tarjetas de Constitución de la mesa, Incidencias y Otros documentos, con su cola `ColaOperaciones`.
