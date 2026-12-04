# Fotos de las actas de escrutinio

En cada escrutinio (autonómico y municipal) los interventores y apoderados pueden guardar una foto del acta original
y enviarla al servidor central; coordinación la ve en el panel.

## Principios
- Las fotos **no pasan por Kafka**: subida HTTP directa (multipart) a la API y guardado síncrono en un almacén de
  ficheros. Kafka sigue solo con los datos (JSON pequeños).
- Son independientes del envío de datos: el escrutinio puede mandarse sin foto y la foto llegar después (o al revés).
- Un acta puede tener varias hojas: hasta **6 fotos por (mesa, tipo, usuario)**. No se borran (son prueba); se pueden
  añadir más. Coordinación también puede subir fotos.
- El móvil comprime antes de subir (lado mayor 2000 px, JPEG calidad 0,8, unos 300-700 KB). El servidor acepta hasta
  **8 MB** por foto y solo JPEG, PNG o WEBP, comprobando los **bytes mágicos** (no solo el Content-Type) y sin fiarse
  nunca del nombre de fichero del cliente.
- Idempotencia por `uuidCliente` (único): el móvil puede reintentar sin duplicar.

## API

### `POST /actas` (multipart/form-data, autenticado)
Campos: `uuidCliente` (UUID), `mesa` (código), `tipo` (`ESCRUTINIO` | `ESCRUTINIO_MUNICIPAL`), `creadoEnMovil` (ISO
8601, opcional) y `foto` (fichero).

Permisos como `POST /envios`: interventor con la mesa asignada, apoderado del concejo de la mesa o coordinación. Con la
clave temporal sin cambiar el token no sirve (403, como el resto).

| Código | Cuándo |
|---|---|
| 201 | Guardada: `{"id", "uuidCliente", "mesa", "tipo", "bytes", "recibidaEn"}` |
| 200 | Mismo `uuidCliente` ya guardado (reintento): la misma respuesta |
| 400 | Falta un campo o `uuidCliente`/`creadoEnMovil` mal formados |
| 403 | Sin permiso sobre la mesa |
| 404 | La mesa no existe |
| 409 | Ese `uuidCliente` ya se usó para otra mesa, tipo o usuario |
| 413 | Foto de más de 8 MB (`interventores.actas.max-bytes`, mensaje del servidor) o petición de más de 10 MB (la corta nginx con `client_max_body_size`) |
| 415 | No es JPEG, PNG ni WEBP (por los bytes) |
| 422 | Tipo no válido, foto vacía, o ya hay 6 fotos de ese usuario para esa mesa y tipo |

Los errores llevan el formato habitual `{"errores": ["..."]}`.

### `GET /coordinacion/actas?mesa=<codigo>` (coordinación)
`[{"id", "mesa", "tipo", "usuario", "nombre", "perfil", "bytes", "contentType", "creadaEnMovil", "recibidaEn"}]`
ordenado por tipo y `recibidaEn`. Sin `mesa` devuelve todas. `nombre` incluye los apellidos.

### `GET /coordinacion/actas/{id}/imagen` (coordinación)
Los bytes de la foto, con su `Content-Type` y `Cache-Control: private, max-age=3600`. 404 si no existe. El panel la
pide con `fetch` + `Authorization` y la muestra como blob URL.

### Contadores
- `GET /coordinacion/panel`: cada mesa lleva `actas: {"ESCRUTINIO": n, "ESCRUTINIO_MUNICIPAL": m}` (0 si no hay). La
  `version` del panel es ahora `max(envio.id) + max(acta_foto.id)`, de modo que una foto nueva también refresca el
  panel y el flujo SSE.
- `GET /mis-mesas`: cada mesa lleva `actas: {"ESCRUTINIO": n, "ESCRUTINIO_MUNICIPAL": m}` con las fotos subidas **por
  ese usuario**, para que la app sepa qué hay ya en el servidor.

Ambos contadores salen de consultas de conjunto (`group by mesa, tipo`); el panel sigue calculándose en segundo plano.

## Almacenamiento
- Tabla `acta_foto` (migración V8): metadatos (`uuid_cliente` único, mesa, tipo, usuario, `ruta`, `content_type`,
  `bytes`, `sha256`, `ancho`/`alto` para JPEG y PNG, `creada_en_movil`, `recibida_en`).
- Ficheros en disco bajo `interventores.actas.directorio` (variable `ACTAS_DIR`, por defecto `./datos/actas`), en
  `<ine del concejo>/<codigo-mesa>/<tipo>/<uuidCliente>.<jpg|png|webp>`. Escritura atómica (fichero temporal en la
  misma carpeta y renombrado). La interfaz `AlmacenActas` permite cambiar a S3 más adelante.
- Entorno de prueba: volumen `actas-datos` montado en `/datos/actas`. **Hay que incluirlo en las copias de seguridad**
  junto con PostgreSQL; el volumen de PostgreSQL no contiene las imágenes.
- nginx (web y panel) permite cuerpos de hasta 10 MB en `/api/` (`client_max_body_size 10m`); por defecto corta en 1 MB.

## Configuración
| Propiedad | Variable | Por defecto |
|---|---|---|
| `interventores.actas.directorio` | `ACTAS_DIR` | `./datos/actas` |
| `interventores.actas.max-bytes` | `ACTAS_MAX_BYTES` | 8388608 |
| `spring.servlet.multipart.max-file-size` / `max-request-size` | | 11MB / 12MB (por encima de nginx, para que Tomcat no corte la conexión; también `server.tomcat.max-swallow-size: 12MB`) |
