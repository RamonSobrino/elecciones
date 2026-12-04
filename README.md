# Interventores Asturias

Aplicación para que los interventores y apoderados del partido envíen en caliente los datos de su mesa el día de las
elecciones autonómicas de Asturias (concurrentes con las municipales), y para que la coordinación los vea en directo.

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `servidor/` | API central: recibe los envíos, valida, evita duplicados y calcula resultados | Spring Boot 4.1 (Java 21) + Kafka + PostgreSQL (H2 en desarrollo) |
| `movil/` | App del interventor y del apoderado; funciona sin cobertura | Angular 22 + Capacitor 8 (APK Android; en iPhone, web) |
| `dashboard/` | Panel de coordinación en directo (hemiciclo, D'Hondt, concejales, mesas pendientes, edición, usuarios) | Angular 22 (SSE) |
| `despliegue/prueba/` | Entorno de prueba completo con Docker Compose y simulador de carga | Docker Compose, nginx, Python 3 |
| `herramientas/` | Conversión del fichero oficial de mesas (`.DAT`) a CSV | Python 3 |
| `docs/` | Documentación de diseño | |

Flujo: móvil → API HTTP de ingesta (valida y responde 202) → Kafka (`envios.entrada`) → consumidores → base de datos.
El móvil nunca habla con Kafka: consulta `GET /envios/{uuid}/estado` hasta ver `GUARDADO` o `RECHAZADO`.

Hay dos formas de arrancar el proyecto:

1. **[Desarrollo en tu ordenador](#1-desarrollo-en-tu-ordenador)**: servidor con H2 en memoria y 4 usuarios de ejemplo,
   y la app y el panel con `npm start`. Lo más rápido para programar.
2. **[Entorno de prueba completo](#2-entorno-de-prueba-completo-docker-compose)**: todo en Docker Compose (PostgreSQL,
   Kafka, servidor, web, panel y APK) con las 1.443 mesas reales de Asturias y 1.443 interventores de prueba.

---

## 0. Requisitos

| Herramienta | Versión | Para qué |
| --- | --- | --- |
| Git | cualquiera reciente | clonar el repositorio |
| Java (JDK) | **21** | servidor (`java -version`) |
| Maven | 3.9 o superior | servidor (`mvn -v`) |
| Node.js | **22** (probado con 22.23) | app móvil y panel (`node -v`) |
| npm | 10 (viene con Node 22) | |
| Docker con Compose v2 | Docker 24 o superior | Kafka en desarrollo y el entorno de prueba completo |
| Python 3 | 3.10 o superior | simulador de carga y herramienta de mesas (solo librería estándar) |
| Android Studio + SDK | opcional | solo para compilar el APK en tu ordenador (el entorno de prueba lo compila en Docker) |

Notas:
- Capacitor 9 exige Node 24; por eso el proyecto usa Capacitor 8 con Node 22. No actualices Capacitor sin cambiar de Node.
- Las pruebas del servidor (`mvn test`) usan Kafka embebido y H2: **no necesitan Docker**.
- Para ejecutar el servidor (`spring-boot:run`) **sí** hace falta un Kafka en `localhost:9092` (ver paso 1.1).

```bash
git clone https://github.com/RamonSobrino/elecciones.git
cd elecciones
```

---

## 1. Desarrollo en tu ordenador

Necesitas tres o cuatro terminales: Kafka, servidor, app móvil y panel.

### 1.1 Kafka (Docker)

```bash
cd servidor
docker compose up -d kafka        # broker Kafka 4.1 en localhost:9092 (KRaft, sin ZooKeeper)
docker compose ps                 # debe aparecer "kafka" en estado running
```

Sin Kafka el servidor arranca y responde a `/salud` y al login, pero **todos los envíos devuelven 503**
("Servidor ocupado, se reintentará") porque la ingesta no puede publicar. Si ves ese 503, revisa Kafka.

### 1.2 Servidor (perfil `dev`, H2 en memoria)

```bash
cd servidor
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

- Escucha en `http://localhost:8080`. Tarda unos 20-40 s la primera vez (Maven descarga dependencias).
- Comprobación: `curl localhost:8080/salud` → `{"estado":"ok"}`.
- El perfil `dev` usa una base H2 **en memoria** (se borra al parar el servidor), crea el esquema con Flyway y carga
  datos de ejemplo: 3 mesas (Oviedo, Gijón y Valdés), candidaturas ficticias `PARTIDO-A/B/C` y una agrupación local.
- Ya permite CORS desde `http://localhost:4200`, `http://localhost:4300` y los orígenes del APK (`https://localhost`, `http://localhost`).

Usuarios de ejemplo del perfil `dev`. Solo existen en la H2 de desarrollo; sus claves de ejemplo están en
`servidor/src/main/java/es/interventores/servidor/demo/DatosDemo.java` (y las de `coordinacion`, `ana` y `luis`, en la
tabla de [`servidor/README.md`](servidor/README.md#arrancar-en-desarrollo)):

| Usuario | Perfil | Qué ve |
| --- | --- | --- |
| `coordinacion` | coordinación | el panel completo |
| `ana` | interventora | mesa `33-044-01-001-A` (Oviedo) |
| `luis` | interventor | mesa `33-024-02-003-B` (Gijón) |
| `pedro` | apoderado | todas las mesas de sus concejos |

Prueba rápida de la API (cambia `<clave>` por la de `ana` de esa tabla):

```bash
TOKEN=$(curl -s -X POST localhost:8080/auth/login -H 'Content-Type: application/json' \
  -d '{"usuario":"ana","password":"<clave>"}' | python3 -c 'import sys,json; print(json.load(sys.stdin)["token"])')
curl -H "Authorization: Bearer $TOKEN" localhost:8080/mis-mesas
```

Más ejemplos (envíos, estado, resultados) y todas las validaciones en [`servidor/README.md`](servidor/README.md).

### 1.3 App móvil en el navegador

```bash
cd movil
npm install          # o "npm ci" para usar exactamente package-lock.json
npm start            # http://localhost:4200, llama al servidor en http://localhost:8080
```

Entra con `ana`, `luis` o `pedro`. La app guarda los envíos en el navegador (IndexedDB) y los reenvía al recuperar la red.

### 1.4 Panel de coordinación

La app móvil ya ocupa el puerto 4200, así que arranca el panel en el **4300** (también permitido por CORS en `dev`):

```bash
cd dashboard
npm install
npm start -- --port 4300   # http://localhost:4300, llama al servidor en http://localhost:8080
```

Entra con `coordinacion`. Si solo vas a usar el panel, `npm start` (puerto 4200) también vale.

### 1.5 Pruebas automáticas y compilación

```bash
cd servidor  && mvn test             # 82 pruebas, ~1 min, Kafka embebido (sin Docker)
cd movil     && npm test             # Vitest, no interactivo (73 pruebas)
cd dashboard && npm test             # Vitest, no interactivo (91 pruebas)
cd movil     && npm run build        # producción en dist/; también build:dev y build:prueba
cd dashboard && npm run build
```

(Cada línea desde la raíz del repositorio.)

### 1.6 Servidor con PostgreSQL en local (opcional)

Para probar con PostgreSQL en vez de H2, sin perfil `dev`. Elige tú las claves y no las guardes en el repositorio:

```bash
cd servidor
export POSTGRES_PASSWORD='<clave local de PostgreSQL>'
docker compose up -d                       # PostgreSQL 17 en :5432 (base y usuario "elecciones") y Kafka en :9092

DATABASE_URL=jdbc:postgresql://localhost:5432/elecciones \
DATABASE_USER=elecciones \
DATABASE_PASSWORD="$POSTGRES_PASSWORD" \
JWT_SECRETO="$(openssl rand -base64 48)" \
KAFKA_REPLICAS=1 \
CORS_ORIGENES=http://localhost:4200,http://localhost:4300 \
DATOS_PRUEBA=true \
CLAVE_PRUEBA='<clave de los interventores de prueba, 8+ caracteres>' \
CLAVE_COORDINACION='<clave de coordinación, 8+ caracteres>' \
mvn spring-boot:run
```

- `DATOS_PRUEBA=true` carga, solo si la base está vacía, los datos de prueba de Asturias (78 concejos, 1.443 mesas,
  un interventor por mesa `i0001`…`i1443`, apoderados `a<código INE>` y candidaturas ficticias). Sin él, la base queda vacía
  y no hay usuarios con los que entrar.
- `JWT_SECRETO` debe tener 32 caracteres o más. Si lo cambias entre arranques, los tokens anteriores dejan de valer.
- Para empezar de cero: `docker compose down -v` (borra los volúmenes **locales** de PostgreSQL y Kafka).

---

## 2. Entorno de prueba completo (Docker Compose)

Levanta todo como en producción, pero con datos de prueba. Es el que está desplegado en el servidor de pruebas.
Detalle completo (túnel de Cloudflare, CORS, varias URLs en el APK) en [`despliegue/prueba/README.md`](despliegue/prueba/README.md).

### 2.1 Configurar y arrancar

```bash
cd despliegue/prueba
cp .env.ejemplo .env
openssl rand -base64 24      # una vez por cada clave: POSTGRES_PASSWORD, CLAVE_PRUEBA, CLAVE_COORDINACION
openssl rand -base64 48      # JWT_SECRETO
nano .env                    # pega las claves y ajusta URL_PUBLICA (ver abajo)
docker compose up -d --build
docker compose ps            # espera a que "servidor" esté healthy (40-60 s: crea 1.443 interventores)
```

- `.env` está en `.gitignore`: **nunca subas las claves al repositorio**. Compose se niega a arrancar si falta alguna.
- `URL_PUBLICA`: dirección (o lista separada por comas, por prioridad) con la que el APK llega al servidor, sin barra final.
  Ejemplo para red local: `URL_PUBLICA=http://192.168.1.50:8099`. Si la cambias, vuelve a hacer `docker compose up -d --build` y regenera el APK.
- Si se accede por https a través de un túnel o proxy, añade esos dominios en `CORS_ORIGENES_EXTRA`.

| Servicio | URL |
| --- | --- |
| App web del interventor (y del iPhone) | `http://<servidor>:8099/` |
| API | `http://<servidor>:8099/api/` (p. ej. `/api/salud`) |
| Panel de coordinación | `http://<servidor>:8100/` |
| APK de Android | `http://<servidor>:8099/descargas/interventores-prueba.apk` |

### 2.2 Generar el APK

```bash
docker compose --profile apk run --rm apk     # varios minutos la primera vez; deja el APK en /descargas/
```

En el móvil hay que permitir instalar apps de orígenes desconocidos. Es un APK debug pensado para pruebas.

### 2.3 Usuarios de prueba

| Usuario | Clave | Perfil |
| --- | --- | --- |
| `i0001` … `i1443` (uno por mesa, en el orden del CSV de mesas) | `CLAVE_PRUEBA` de `.env` | interventor |
| `a` + código INE del concejo (p. ej. `a33044`, Oviedo) | `CLAVE_PRUEBA` de `.env` | apoderado de ese concejo |
| `coordinacion` | `CLAVE_COORDINACION` de `.env` | coordinación |

Desde el panel (pestaña de usuarios) se crean usuarios nuevos con clave temporal, que deben cambiar al entrar
(ver [`docs/usuarios.md`](docs/usuarios.md)).

### 2.4 Simular la jornada electoral

```bash
python3 simular.py --url http://localhost:8099/api --clave '<CLAVE_PRUEBA>' \
    --interventores 1443 --hilos 20 --fase todo --coordinacion-clave '<CLAVE_COORDINACION>'
```

- Fases: `participacion12`, `participacion14`, `participacion16`, `participacion18`, `escrutinio`, `escrutinio_municipal` o `todo`.
- Lánzalo contra la IP local o `localhost`, **no contra el túnel de Cloudflare** (responde 403 a clientes que no son navegador).
- Repetir una fase envía correcciones (versión 2, 3…), no duplicados. Rendimiento medido en [`docs/rendimiento.md`](docs/rendimiento.md).

Después de simular, para dejar la base sin envíos **pero con mesas y usuarios**, vacía solo las tablas de envíos:

```bash
docker compose exec postgres psql -U elecciones -d elecciones -c 'TRUNCATE envio_voto, envio, envio_estado;'
```

### 2.5 Operación

```bash
docker compose logs -f servidor     # registros del servidor
docker compose ps                   # estado de los servicios
docker compose down                 # parar conservando los datos
docker compose up -d --build        # actualizar tras un git pull
```

`docker compose down -v` **borra la base de datos, Kafka y el APK**. En el servidor de pruebas compartido no lo
ejecutes sin acuerdo previo.

---

## 3. App móvil en dispositivos

### Android en desarrollo (emulador o móvil por cable)

Necesita Android Studio y el servidor de desarrollo arrancado (paso 1.2).

```bash
cd movil
npm install
npm run sync:dev       # build de desarrollo + cap sync android (permite http)
npx cap open android   # abre Android Studio: Run en el emulador, o Build > Build APK(s)
```

En el emulador la app llama a `http://10.0.2.2:8080` (tu ordenador). En un móvil físico, cambia
`urlsServidorNativo` en `movil/src/environments/environment.development.ts` por la IP de tu ordenador (p. ej. `http://192.168.1.20:8080`).

### Android para la jornada (producción)

1. En `movil/src/environments/environment.ts` sustituye los dos `https://CAMBIAR-servidor...` por la URL https del servidor real.
2. `npm run sync` (build de producción + `cap sync android`; solo admite https).
3. En Android Studio, *Build > Generate Signed Bundle / APK* y firma en release.

### iPhone

Los interventores con iPhone usan la **web** (`http://<servidor>:8099/` en el entorno de prueba) desde Safari; la app
funciona igual, con la cola local en el navegador. No hay proyecto iOS nativo en el repositorio: generarlo requiere macOS y
Xcode (`npx cap add ios`) y no está preparado ni probado.

Más detalle en [`movil/README.md`](movil/README.md).

---

## 4. Datos de mesas

- Las mesas de prueba están en `servidor/src/main/resources/prueba/` (`mesas-asturias.csv`, `concejos-asturias.csv` y
  `secciones-asturias-2023.csv`): las 1.443 mesas, locales y direcciones del BOPA núm. 197 de 12-10-2026. El censo por mesa
  es una estimación (censo de la sección en 2023 repartido entre sus mesas).
- Código de mesa: `33-<ine>-<distrito>-<seccion>-<letra>` (`U` si la sección tiene una sola mesa).
- Para cargar el fichero oficial de infoelectoral (descárgalo desde el navegador: la web está tras Cloudflare):

  ```bash
  python3 herramientas/mesas_infoelectoral.py 09xxxxxx.DAT > mesas.csv
  ```

  Genera `ine;distrito;seccion;mesa;censo`. Revisa las columnas antes de sustituir el CSV de prueba, que además lleva
  local, dirección y localidad.
- Los datos solo se cargan con la base vacía; para recargarlos hay que empezar con una base nueva.

---

## 5. Problemas frecuentes

| Síntoma | Causa y solución |
| --- | --- |
| Todos los envíos responden 503 | Kafka no está arrancado o no es accesible en `KAFKA_BOOTSTRAP` (por defecto `localhost:9092`). |
| `Port 4200 is already in use` | Ya tienes la otra app en ese puerto: `npm start -- --port 4300`. |
| "Invalid CORS request" (403) en el navegador | Añade el origen a `CORS_ORIGENES` (desarrollo) o `CORS_ORIGENES_EXTRA` (entorno de prueba). |
| El servidor no arranca: falta `JWT_SECRETO` | Fuera del perfil `dev` es obligatorio (32 caracteres o más). |
| No puedo entrar con ningún usuario en PostgreSQL | La base se creó sin `DATOS_PRUEBA=true`. Bórrala (`docker compose down -v`, solo en local) y arranca con él. |
| `simular.py` recibe 403 | Estás usando el dominio del túnel de Cloudflare; usa la IP local. |
| El APK no conecta | Revisa `URL_PUBLICA`, regenera el APK y comprueba `http://<servidor>:8099/api/salud` desde el navegador del móvil. |

---

## 6. Documentación

- [`docs/estructura.md`](docs/estructura.md): estructura del sistema.
- [`docs/dashboard.md`](docs/dashboard.md): panel de coordinación, API y edición por coordinación.
- [`docs/usuarios.md`](docs/usuarios.md): perfiles, apoderados, contraseñas y API de gestión de usuarios.
- [`docs/rendimiento.md`](docs/rendimiento.md): ajustes, regla de escalado y medidas.
- [`docs/capturas/`](docs/capturas/): capturas del panel con la simulación completa.
- [`servidor/README.md`](servidor/README.md): API, validaciones, Kafka y variables de entorno de producción.
- [`movil/README.md`](movil/README.md): funcionamiento sin cobertura y generación del APK.
- [`despliegue/prueba/README.md`](despliegue/prueba/README.md): entorno de prueba, túnel y simulación.
