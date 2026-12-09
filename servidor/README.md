# Servidor central de interventores

API central de la app con la que los interventores de un partido envían los datos de su mesa electoral
(elecciones autonómicas de Asturias): participación a las 14:00 y a las 18:00 y escrutinio final.
Coordinación consulta los resultados, el reparto de escaños (D'Hondt con barrera del 3 %) y las mesas pendientes.

Tecnología: Spring Boot 4.1.3, Java 21, Maven, JPA + Flyway, Kafka, PostgreSQL en producción y H2 en desarrollo y pruebas.

## Arrancar en desarrollo

```bash
docker compose up -d kafka        # broker Kafka en localhost:9092 (KRaft, sin ZooKeeper)
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

`docker-compose.yml` también levanta PostgreSQL 17 (`POSTGRES_PASSWORD=<clave local> docker compose up -d postgres`, base y usuario
`elecciones`, la clave que elijas) para probar sin H2: arranca sin el perfil `dev` con `DATABASE_URL=jdbc:postgresql://localhost:5432/elecciones`,
`DATABASE_USER=elecciones`, `DATABASE_PASSWORD` con esa misma clave, `KAFKA_REPLICAS=1` y `JWT_SECRETO` (32 caracteres o más).
El perfil `dev` sigue usando H2, pero necesita el broker Kafka. Las pruebas (`mvn test`) usan Kafka embebido y no necesitan Docker.

El perfil `dev` usa H2 en memoria y crea datos de ejemplo (`interventores.datos-demo=true`) si la base está vacía:

| Usuario | Clave | Rol | Mesa |
|---|---|---|---|
| coordinacion | cambiar-esto | coordinación | todas |
| ana | clave-ana | interventor | 33-044-01-001-A (Oviedo) |
| luis | clave-luis | interventor | 33-024-02-003-B (Gijón) |

También hay una mesa de Valdés (33-076-01-001-A) sin interventor, y las candidaturas ficticias PARTIDO-A, PARTIDO-B y PARTIDO-C.
Las circunscripciones son Central (34 escaños), Occidental (6) y Oriental (5).

Pruebas: `mvn test`.

## Variables de entorno en producción

| Variable | Significado |
|---|---|
| `DATABASE_URL` | URL JDBC, p. ej. `jdbc:postgresql://servidor:5432/elecciones` |
| `DATABASE_USER` | Usuario de la base de datos |
| `DATABASE_PASSWORD` | Clave de la base de datos |
| `JWT_SECRETO` | Clave para firmar los tokens, de al menos 32 caracteres (obligatoria) |
| `JWT_HORAS` | Duración del token en horas (por defecto 20) |
| `KAFKA_BOOTSTRAP` | Brokers de Kafka (por defecto `localhost:9092`) |
| `KAFKA_REPLICAS` | Factor de réplica de los topics (3 por defecto; 1 en el perfil `dev`) |
| `KAFKA_SECURITY_PROTOCOL` | Opcional: `PLAINTEXT` (por defecto), `SSL`, `SASL_SSL`... |
| `KAFKA_SASL_MECHANISM` | Opcional: `PLAIN`, `SCRAM-SHA-512`... |
| `KAFKA_SASL_JAAS` | Opcional: cadena JAAS con usuario y clave del Kafka gestionado |

El esquema lo crea Flyway al arrancar. En producción no se crean datos de ejemplo.

## API

Todas las llamadas, salvo `/salud` y `/auth/login`, necesitan la cabecera `Authorization: Bearer <token>`.
Los errores devuelven `{"errores": ["mensaje en español", ...]}`.

| Método y ruta | Quién | Descripción |
|---|---|---|
| `GET /salud` | público | Devuelve `{"estado":"ok"}` |
| `POST /auth/login` | público | Devuelve token, nombre, `coordinacion`, `perfil`, `debeCambiarPassword` y `zonas` (`[{id, nombre}]`, solo coordinador de zona). Actualiza `ultimo_acceso`. 401 si los datos son incorrectos o el usuario está inactivo |
| `GET /mis-mesas` | interventor, apoderado | Sus mesas (las de sus concejos si es apoderado), `perfil`, `concejos` y la lista de candidaturas |
| `POST /auth/cambiar-password` | cualquier usuario | Cambia la clave propia (204). Obligatorio tras recibir una temporal. Ver `docs/usuarios.md` |
| `/coordinacion/usuarios`, `/coordinacion/concejos`, `/coordinacion/mesas` | coordinación | Gestión de usuarios. Ver `docs/usuarios.md` |
| `POST /envios` | interventor | Envía participación o escrutinio. **202** `{"uuidCliente","estado":"ACEPTADO"}` si se acepta y se guardará enseguida; 200 con `duplicado=true` si ya estaba guardado |
| `GET /envios/{uuid}/estado` | su interventor o coordinación | `{uuidCliente, estado, motivo, version, actualizadoEn}`. Estados: `ACEPTADO`, `GUARDADO`, `RECHAZADO`. 404 si no existe, 403 si es de otro interventor |
| `GET /resultados` | coordinación central | Totales de Asturias y por circunscripción, escaños y datos por mesa (403 para un coordinador de zona) |
| `GET /coordinacion/mesas-pendientes?tipo=...` | coordinación | Mesas sin ningún envío del tipo indicado (o `CONSTITUCION`), con sus interventores. Solo las de su ámbito |
| `POST /constitucion` | interventor, apoderado, coordinación | Constitución de la mesa. 201, 200 (reintento), 409, 400, 403, 404. Ver `docs/zonas-y-jornada.md` |
| `POST /incidencias`, `GET /mis-incidencias` | interventor, apoderado, coordinación | Incidencias de la mesa y las propias con la nota de coordinación |
| `POST /actas` y `POST /documentos` (alias) | interventor, apoderado, coordinación | Documentos de la mesa (actas, constitución, incidencia, otros). Ver `docs/actas.md` |
| `GET/POST/PUT/DELETE /coordinacion/zonas...` | coordinación | Zonas: ver (cada uno las suyas) y editar (solo central) |
| `GET /coordinacion/incidencias`, `PUT /coordinacion/incidencias/{id}` | coordinación | Lista filtrada por ámbito y cambio de estado con nota |
| `GET /coordinacion/cobertura` | coordinación | Semáforo de cobertura por mesa con quién llamar |
| `GET /coordinacion/documentos` | coordinación | Documentos subidos (paginado, por ámbito) |
| `GET /coordinacion/panel`, `/coordinacion/panel/eventos` | coordinación | Panel en directo filtrado por ámbito. Ver `docs/dashboard.md` |

**Para la app móvil:** tratar 200 y 202 como "entregado" y dejar de reintentar. Después puede consultar
`GET /envios/{uuid}/estado` hasta ver `GUARDADO` (con su versión) o `RECHAZADO` (con el motivo). Un 503 significa que el servidor
no pudo aceptar el envío (Kafka no confirmó a tiempo): hay que reintentar con el mismo `uuidCliente`.

Ejemplos:

```bash
# Entrar
TOKEN=$(curl -s -X POST localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"ana","password":"clave-ana"}' | jq -r .token)

# Mis mesas
curl -H "Authorization: Bearer $TOKEN" localhost:8080/mis-mesas

# Participación (tipo PARTICIPACION_14 o PARTICIPACION_18)
curl -X POST localhost:8080/envios -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"uuidCliente":"6f1c2b3e-8a54-4a52-9d1e-0b6c1f2a9a01","mesa":"33-044-01-001-A",
       "tipo":"PARTICIPACION_14","votantes":120,"creadoEnMovil":"2026-05-17T14:00:00+02:00"}'

# Escrutinio
curl -X POST localhost:8080/envios -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"uuidCliente":"0d9a4c77-3c1e-4f0b-a6c3-5f2e7b1d8e02","mesa":"33-044-01-001-A","tipo":"ESCRUTINIO",
       "votantes":465,"votosBlancos":10,"votosNulos":5,
       "votosCandidaturas":{"PARTIDO-A":250,"PARTIDO-B":150,"PARTIDO-C":50},
       "observaciones":"","creadoEnMovil":"2026-05-17T21:00:00+02:00"}'

# Coordinación
TOKEN_C=$(curl -s -X POST localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"coordinacion","password":"cambiar-esto"}' | jq -r .token)
curl -H "Authorization: Bearer $TOKEN_C" localhost:8080/resultados
curl -H "Authorization: Bearer $TOKEN_C" "localhost:8080/coordinacion/mesas-pendientes?tipo=ESCRUTINIO"
```

## Coordinadores de zona, constitución, incidencias y cobertura

Diseño completo en `docs/zonas-y-jornada.md`. Resumen de lo implementado:

- **Ámbito.** El token de un coordinador de zona lleva el scope `coordinacion` y la claim `perfil`; sus zonas se leen de la
  base de datos (caché de 5 s que se invalida al editar zonas o usuarios, `ServicioAmbito`). Todo `/coordinacion/**` filtra por
  ese ámbito y responde `403 {"errores":["Fuera de tu zona"]}` fuera de él. Solo coordinación central edita zonas, crea
  coordinadores y llama a `/resultados`.
- **Zonas.** `InicializadorZonas` precarga al arrancar las 18 Juntas Electorales de Zona desde
  `zonas/juntas-electorales-zona-asturias.csv` (`ine;zona_codigo;zona_nombre`) y después solo asigna concejos sin zona. Se desactiva
  con `interventores.zonas.precargar=false`. `POST /coordinacion/zonas/restablecer` vuelve a la asignación oficial.
- **Participación de referencia.** `CargadorReferencia` lee `prueba/participacion-2023.csv` (`ine;hora;censo;votantes`, hora
  `14`, `18` o `FINAL`) si la tabla está vacía; es tolerante (sin fichero o con filas inválidas, simplemente no hay referencia).
  Propiedades: `interventores.referencia.eleccion` (etiqueta, por defecto "Autonómicas 2023") y
  `interventores.referencia.fichero` (por defecto `classpath:prueba/participacion-2023.csv`).
- **Cobertura.** `interventores.jornada.inicio` (ISO 8601, opcional): si se configura, solo cuentan los accesos desde esa hora.
- **Panel.** `CalculadorPanel` calcula un modelo de toda Asturias con consultas de conjunto (sin N+1) y `ServicioPanel` lo
  recalcula en segundo plano; cada ámbito (central o zona) recibe su vista, cacheada por ámbito dentro de cada modelo. La
  `version` es la suma de los últimos ids de `envio`, `acta_foto`, `constitucion_mesa` e `incidencia_historial`; un login o una
  edición de zonas/usuarios fuerzan el recálculo sin cambiar la versión anunciada.
- Usuarios de prueba: `DatosDemo` (dev) añade `zona-oviedo` / `clave-zona`; `DatosPrueba` crea `z01`..`z18` (un coordinador por
  zona, con la clave común de prueba) y deja sin interventor asignado una de cada 50 mesas (el usuario `iNNNN` existe, sin mesa).

## Reglas de validación de un envío

Códigos de respuesta: 400 JSON o campos mal formados, 401 sin token o clave incorrecta, 403 mesa no asignada
(coordinación puede enviar a cualquier mesa), 404 mesa inexistente, 409 identificador ya usado para otros datos,
422 datos incoherentes, 503 servidor ocupado. Todas estas comprobaciones, salvo el 409 de un uuid
que aún no se guardó, se hacen antes de aceptar el envío (la respuesta 4xx es síncrona).

- Los votantes no pueden superar el censo de la mesa.
- Participación: solo lleva el número de votantes (sin blancos, nulos ni votos de candidaturas).
- Escrutinio: son obligatorios blancos, nulos y los votos de **todas** las candidaturas (0 si no tienen votos);
  no se admiten candidaturas desconocidas ni votos negativos.
- Escrutinio: candidaturas + blancos + nulos debe ser igual a los votantes.

## Duplicados y correcciones

- El móvil genera un `uuidCliente` por cada envío y lo repite en los reintentos. Si el servidor ya lo tiene guardado,
  responde 200 con `duplicado=true` y la misma versión, sin guardar nada nuevo. Si ese uuid se usó con otra mesa,
  tipo o interventor, responde 409.
- Una corrección es un envío con un uuid nuevo para la misma mesa y tipo: se guarda como versión 2, 3, etc.
  Los envíos nunca se modifican ni se borran; `/resultados` usa siempre la versión más alta.
- Envíos simultáneos: se bloquea la fila de la mesa mientras se numera la versión, y el choque por uuid repetido
  se resuelve volviendo a mirar si ya estaba (hasta 3 intentos; después, 503 "Servidor ocupado, se reintentará").
- Las restricciones únicas de la base de datos (`uuid_cliente` y `mesa + tipo + versión`) son la última garantía.

## Resultados

Los escaños de cada circunscripción se reparten por D'Hondt entre las candidaturas con al menos el 3 % de los votos
válidos (candidaturas + blancos) de la circunscripción, usando los escrutinios vigentes de las mesas ya escrutadas.

## Kafka

Flujo: móvil --HTTP--> API de ingesta --publica--> `envios.entrada` --> consumidor --> PostgreSQL. El consumidor publica en
`envios.procesados` y, si un envío no se puede guardar nunca, en `envios.rechazados`. El móvil nunca habla con Kafka.

| Topic | Particiones | Clave | Contenido |
|---|---|---|---|
| `envios.entrada` | 6 | código de mesa | `{"interventorId", "envio": {...datos del envío...}}` |
| `envios.procesados` | 3 | código de mesa | `{mesa, tipo, version, uuidCliente}` de cada envío guardado |
| `envios.rechazados` | 1 | código de mesa | Cola de mensajes muertos: el mensaje original y, en cabeceras, el motivo |

La clave es la mesa, así que los envíos de una misma mesa van a la misma partición y se guardan en orden.
Los topics se crean al arrancar (`NewTopic`); el factor de réplica es `KAFKA_REPLICAS`.

**API de ingesta (`POST /envios`).** Si el uuid ya está en la tabla `envio`, responde como siempre (200 duplicado o 409).
Si no, valida de forma síncrona (404 mesa inexistente, 403 mesa no asignada, 422 datos incoherentes, 400 formato),
anota el envío como `ACEPTADO` en `envio_estado`, lo publica y espera la confirmación del broker (máximo 10 s). Si Kafka no
confirma, responde 503 y borra la fila `ACEPTADO` que acababa de crear (se anota antes de publicar para que el consumidor
nunca llegue antes que la fila). Si el uuid ya estaba `ACEPTADO` y no guardado (reintento del móvil), **se vuelve a
publicar**: así se recupera un envío cuya publicación se perdió, y el consumidor es idempotente.

**Idempotencia en tres capas:**
1. API: un uuid ya guardado devuelve 200 sin publicar; `envio_estado` evita filas repetidas por uuid.
2. Consumidor: `RecepcionEnvios`/`ServicioEnvios` buscan el uuid antes de guardar, así que un mensaje repetido no crea otra versión.
3. Base de datos: restricciones únicas de `uuid_cliente` y de `mesa + tipo + versión`.

**Consumidor** (grupo `guardado-envios`): offsets confirmados a mano, solo después de guardar (sin auto-commit; lectura
`read_committed`, 50 registros por lectura). Tras guardar anota `GUARDADO` con la versión y publica en `envios.procesados`.

**Reintentos y cola de rechazados.**
- Errores temporales (base de datos caída, 503 de `RecepcionEnvios`, Kafka sin confirmar): `@RetryableTopic` los reenvía a topics de
  reintento (`envios.entrada-retry-*`) con espera creciente. Por defecto 4 intentos en total, con esperas de 30 s, 2 min y 8 min
  (`interventores.kafka.intentos`, `espera-ms` y `multiplicador` en `kafka.yml`). Si se agotan, el mensaje va a `envios.rechazados`.
- Errores permanentes (mesa inexistente o no asignada, 409, 422, JSON ilegible): van directos a `envios.rechazados`, sin reintentos.
- Un oyente de `envios.rechazados` anota el estado `RECHAZADO` con el motivo (si el mensaje tiene un uuid legible).
- `@RetryableTopic` crea también `envios.entrada-dlt`, que queda sin uso: el último salto se redirige a `envios.rechazados`.

Un envío rechazado por agotar los reintentos se puede volver a intentar: el móvil reenvía con el mismo uuid y vuelve a `ACEPTADO`.

**Despliegue recomendado:** en producción, un Kafka gestionado con 3 brokers y `KAFKA_REPLICAS=3` (los topics se crean con
`min.insync.replicas=2`, y el productor usa `acks=all` e idempotencia). Para SASL/SSL, usar `KAFKA_SECURITY_PROTOCOL`,
`KAFKA_SASL_MECHANISM` y `KAFKA_SASL_JAAS`. Se pueden ejecutar varias instancias del servidor: comparten el grupo
`guardado-envios` y Kafka reparte entre ellas las 6 particiones.
