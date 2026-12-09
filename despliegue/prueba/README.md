# Entorno de prueba general (Asturias)

Despliegue con Docker Compose en un servidor Debian (Docker y compose v2) para probar la app completa con
datos **ficticios** a escala de Asturias.

**Todos los datos son de prueba:** los 78 concejos, las 1.443 mesas y los locales electorales (nombre, dirección y localidad) son los oficiales de la
relación del BOPA de 12-10-2026 (generales del 29-N-2026), pero el censo por mesa es una estimación (censo de la sección
en 2023 repartido entre sus mesas), y los interventores y las candidaturas (PSOE, PP, Vox, IU-CXA, Foro Asturias, Podemos Asturies)
se generan solo para la prueba. No son datos reales de ninguna elección.

## Qué levanta

| Servicio | Qué es | Expuesto |
|---|---|---|
| `postgres` | PostgreSQL 17 con volumen | No |
| `kafka` | Kafka 4.1 (KRaft, un solo broker) con volumen | No |
| `servidor` | API Spring Boot; al arrancar con la base vacía crea los datos de prueba (`DATOS_PRUEBA=true`) | No (solo por nginx) |
| `web` | nginx: web de la app en `/`, API en `/api/`, descargas en `/descargas/` | **Puerto `PUERTO_WEB` (8099)** |
| `dashboard` | nginx: panel de coordinación en `/`, API en `/api/` y flujo en directo (SSE) sin búfer | **Puerto `PUERTO_DASHBOARD` (8100)** |
| `apk` | Solo bajo demanda (perfil `apk`): compila el APK debug y lo deja en `/descargas/` | No |

## Puesta en marcha

```bash
cd despliegue/prueba
cp .env.ejemplo .env
# Genera claves y edita .env (URL_PUBLICA, claves):
openssl rand -base64 24      # POSTGRES_PASSWORD, CLAVE_PRUEBA, CLAVE_COORDINACION (8 caracteres o más)
openssl rand -base64 48      # JWT_SECRETO (32 o más)
docker compose up -d --build
docker compose --profile apk run --rm apk     # genera el APK (tarda varios minutos la primera vez)
```

`URL_PUBLICA` es la dirección (o direcciones) con la que el APK llega al servidor, sin barra final. Admite **una lista
separada por comas, por orden de prioridad**, p. ej.:

```
URL_PUBLICA=https://interventores.ramon-lab-ai.com,http://192.168.1.129:8099
```

Una sola URL sigue valiendo (`http://192.168.1.129:8099` o `https://interventores.example.org`). Se incrusta al compilar:
si la cambias, vuelve a ejecutar `docker compose up -d --build` y regenera el APK.

Cómo elige el APK el servidor: al arrancar, al volver a primer plano, al volver la red y cuando una petición falla por
error de red (no por un 4xx/5xx), prueba `GET <url>/api/salud` (3 s de espera) en orden y usa la primera que responde 200.
Recuerda la última buena y la prueba primero la próxima vez. Los envíos en cola no se pierden al cambiar: se reintentan
contra el servidor activo. En la parte inferior de la app aparece "Servidor: interventores.ramon-lab-ai.com" o
"Servidor: red local". La web (navegador) usa siempre `/api` del mismo origen.

Si alguna URL de la lista es `http://`, el APK se compila con `CAP_DEV=1` (el WebView admite llamar a un servidor http) y el
manifest de debug ya permite tráfico en claro, así que conviven un host https y una IP http en el mismo APK. En http por IP el
navegador no ofrece `crypto.randomUUID`; la app usa un generador propio de UUID v4 (`nuevoUuid`).

## Probar desde fuera de la red local (túnel de Cloudflare)

En el túnel (Zero Trust > Networks > Tunnels > Public hostnames) añade:

| Hostname público | Servicio | Qué sirve |
|---|---|---|
| `interventores.ramon-lab-ai.com` | `http://localhost:8099` | app web, API (`/api`) y descarga del APK (`/descargas/`) |
| `coordinacion.ramon-lab-ai.com` | `http://localhost:8100` | panel de coordinación |

(Si `cloudflared` corre en otro contenedor, sustituye `localhost` por la IP o el nombre del servidor.) El flujo en directo
(SSE) del panel funciona a través de Cloudflare: el nginx del panel ya desactiva el búfer y el servidor envía un ping cada
20 s, por debajo del límite de inactividad de 100 s de Cloudflare.

Recomendaciones:

- Protege con **Cloudflare Access solo el hostname del panel** (`coordinacion...`). **No pongas Access en el de la app/API**
  (`interventores...`): el APK no puede pasar el login de Access y dejaría de funcionar.
- Compila el APK con `URL_PUBLICA=https://interventores.ramon-lab-ai.com,http://192.168.1.129:8099`: desde fuera usa el
  túnel y en la red local cae a la IP si el túnel no responde (o al revés, cambia el orden si prefieres la red local primero).
- Descarga el APK en `https://interventores.ramon-lab-ai.com/descargas/interventores-prueba.apk`.
- CORS: añade en `.env` `CORS_ORIGENES_EXTRA=https://interventores.ramon-lab-ai.com,https://coordinacion.ramon-lab-ai.com`.
  Aunque la web y el panel llaman a su propio dominio, detrás del túnel nginx recibe la petición por http y Spring ve el
  origen `https://...` como otro distinto ("Invalid CORS request", 403). Los orígenes del WebView del APK
  (`https://localhost`, `http://localhost`, `capacitor://localhost`) ya están siempre permitidos.

El servidor tarda unos 40-60 s en estar listo (crea 1.443 interventores; el `healthcheck` lo espera).

## URLs

- Web de la app: `http://<servidor>:8099/` (en iPhone se usa la web; el APK es solo para Android).
- Panel de coordinación: `http://<servidor>:8100/` (entra con el usuario `coordinacion`).
- API: `http://<servidor>:8099/api/` (por ejemplo `/api/salud`).
- APK: `http://<servidor>:8099/descargas/interventores-prueba.apk` (hay que permitir instalar apps de orígenes desconocidos).

iOS requiere macOS y Xcode, así que no se genera aquí.

## Usuarios de prueba

| Usuario | Clave | Rol |
|---|---|---|
| `i0001` ... `i1443` (uno por mesa, en el orden del CSV) | `CLAVE_PRUEBA` de `.env` | interventor de una mesa |
| `coordinacion` | `CLAVE_COORDINACION` de `.env` | coordinación |

Las 1.443 mesas salen de `servidor/src/main/resources/prueba/mesas-asturias.csv` (BOPA núm. 197 de 12-10-2026), con
código `33-<ine>-<distrito>-<seccion>-<letra>` (p. ej. `33-001-01-001-B`, Allande, en el "EDIFICIO ESCOLAR DE BERDUCEDO",
localidad BERDUCEDO; `U` si la sección tiene una sola mesa, `A`, `B`... si tiene varias). El nombre del colegio es el del
local real; la dirección y la localidad también salen del CSV. `i0001`... sigue el orden del CSV. Los datos solo se
crean si la base está vacía. Si en el servidor estuvieran activos a la vez `DATOS_DEMO` y `DATOS_PRUEBA`, gana la demo
y no se crean los de prueba. Sin ese CSV, el servidor estima las mesas desde las secciones de 2023 (1.456 mesas).

## Dos elecciones

Las autonómicas y las municipales son el mismo día en las mismas mesas, así que cada mesa tiene dos escrutinios
(`ESCRUTINIO`, autonómico, y `ESCRUTINIO_MUNICIPAL`) y una sola participación común. Los datos de prueba crean
candidaturas municipales ficticias por concejo: PSOE, PP, VOX e IU-CXA en todos, FORO con censo >= 5.000, PODEMOS con
censo >= 20.000 y una agrupación local `AV` ("Agrupación vecinal de <concejo>"). En el panel, `repartoConcejales` sale
del escrutinio municipal real y ya no es una proyección del voto autonómico (ver `docs/dashboard.md`).

## Simular carga

Solo necesita Python 3:

```bash
python3 simular.py --url http://localhost:8099/api --clave '<CLAVE_PRUEBA>' \
    --interventores 200 --hilos 20 --fase todo --coordinacion-clave '<CLAVE_COORDINACION>'
```

Fases: `participacion12`, `participacion14`, `participacion16`, `participacion18`, `escrutinio` (autonómico),
`escrutinio_municipal`, `constitucion`, `incidencias`, `documentos` o `todo` (todas, en el orden de la jornada:
constitución, documentos, participación de las 12 h, incidencias, participación de las 14, 16 y 18 h, escrutinio
autonómico y municipal). Los votantes crecen con la hora: ~12 % del censo a las 12 h,
~22 % a las 14 h, ~33 % a las 16 h, ~45 % a las 18 h y ~58 % en el escrutinio. El municipal usa las
`candidaturasMunicipales` que `/mis-mesas` da para cada mesa y unos votantes parecidos a los del autonómico (±2 %, sin
pasar del censo); conviene lanzar `escrutinio` antes (con `todo` ya va en ese orden). Imprime los códigos HTTP y los tiempos, y con
`--coordinacion-clave` un resumen de `GET /resultados` y del panel (constituidas, incidencias por estado y cobertura).
Los 503 se reintentan con el mismo uuid. Repetir una fase de datos envía correcciones (nuevas versiones), no duplicados.

Fases de la jornada (solo los interventores que tienen mesa; el 2 % de las mesas sin interventor de los datos de
prueba no participa):
- `constitucion`: cada interventor confirma la constitución de su mesa a una hora entre las 8:30 y las 9:30 simuladas;
  ~1 % se declara «no constituida» con una observación. Repetirla manda una constitución nueva (vale la última).
- `incidencias`: ~4 % de las mesas abren una incidencia con categoría y gravedad aleatorias; la mitad con una foto
  JPEG pequeña (generada en memoria, distinta cada vez) como documento `INCIDENCIA`. Con `--coordinacion-clave`,
  coordinación atiende después una parte: ~25 % pasa a `EN_GESTION` y ~30 % a `EN_GESTION` y luego `RESUELTA`, con
  nota (el resto queda `ABIERTA`). Repetirla abre incidencias nuevas.
- `documentos`: ~10 % de las mesas suben una foto del acta de constitución y ~2 % un «otro documento» con descripción
  (límite de 6 y 10 fotos por mesa, tipo y usuario).

## Borrar los datos de simulación

Tras simular se borran todos los datos de la simulación (decidido por Ramon el 2026-12-09), sin tocar mesas, usuarios
ni zonas, y nunca el volumen de PostgreSQL:

```bash
docker compose exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' <<'SQL'
TRUNCATE incidencia_historial, constitucion_mesa, acta_foto, incidencia, envio_voto, envio, envio_estado;
SQL
docker compose exec servidor sh -c 'rm -rf /datos/actas/*'
```

## Reiniciar desde cero

```bash
docker compose down -v      # borra también la base, Kafka y el APK; vuelve a crear los datos al arrancar
docker compose up -d --build
```

Otros comandos: `docker compose logs -f servidor`, `docker compose ps`, `docker compose down` (conserva los datos).

## Qué queda expuesto

Solo los puertos `PUERTO_WEB` y `PUERTO_DASHBOARD` (nginx, sin TLS). PostgreSQL, Kafka y el servidor no publican puertos en el host.
Es un entorno de prueba: usa claves aleatorias, no lo dejes abierto a Internet sin https y destrúyelo al terminar.
