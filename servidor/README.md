# Servidor central de interventores

API central de la app con la que los interventores de un partido envían los datos de su mesa electoral
(elecciones autonómicas de Asturias): participación a las 14:00 y a las 18:00 y escrutinio final.
Coordinación consulta los resultados, el reparto de escaños (D'Hondt con barrera del 3 %) y las mesas pendientes.

Tecnología: Spring Boot 4.1.3, Java 21, Maven, JPA + Flyway, PostgreSQL en producción y H2 en desarrollo y pruebas.

## Arrancar en desarrollo

```bash
mvn spring-boot:run -Dspring-boot.run.profiles=dev
```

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

El esquema lo crea Flyway al arrancar. En producción no se crean datos de ejemplo.

## API

Todas las llamadas, salvo `/salud` y `/auth/login`, necesitan la cabecera `Authorization: Bearer <token>`.
Los errores devuelven `{"errores": ["mensaje en español", ...]}`.

| Método y ruta | Quién | Descripción |
|---|---|---|
| `GET /salud` | público | Devuelve `{"estado":"ok"}` |
| `POST /auth/login` | público | Devuelve el token, el nombre y si es coordinación. 401 si los datos son incorrectos |
| `GET /mis-mesas` | interventor | Sus mesas (por código) y la lista de candidaturas |
| `POST /envios` | interventor | Envía participación o escrutinio. 201 si es nuevo, 200 con `duplicado=true` si ya estaba |
| `GET /resultados` | coordinación | Totales de Asturias y por circunscripción, escaños y datos por mesa |
| `GET /coordinacion/mesas-pendientes?tipo=...` | coordinación | Mesas sin ningún envío del tipo indicado, con sus interventores |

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

## Reglas de validación de un envío

Códigos de respuesta: 400 JSON o campos mal formados, 401 sin token o clave incorrecta, 403 mesa no asignada
(coordinación puede enviar a cualquier mesa), 404 mesa inexistente, 409 identificador ya usado para otros datos,
422 datos incoherentes, 503 servidor ocupado.

- Los votantes no pueden superar el censo de la mesa.
- Participación: solo lleva el número de votantes (sin blancos, nulos ni votos de candidaturas).
- Escrutinio: son obligatorios blancos, nulos y los votos de **todas** las candidaturas (0 si no tienen votos);
  no se admiten candidaturas desconocidas ni votos negativos.
- Escrutinio: candidaturas + blancos + nulos debe ser igual a los votantes.

## Duplicados y correcciones

- El móvil genera un `uuidCliente` por cada envío y lo repite en los reintentos. Si el servidor ya lo tiene,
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
