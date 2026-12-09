# Interventores Asturias

## Qué es
App para que los interventores del partido envíen datos en caliente el día de las elecciones autonómicas de Asturias (concurrentes con municipales), sustituyendo el proceso manual; coordinación lo ve en directo. Dimensionado a máximos: 1.443 mesas reales (BOPA 12-10-2026, con local y dirección), 78 concejos, ~1.500 interventores y pico de carga de 20 a 22 h.

## Normas de trabajo de Ramon (importante)
- Responder siempre en español.
- Opus solo para planificar y diseñar. Implementación, pruebas y tareas mecánicas: delegar en subagentes con modelo Sonnet (o Haiku para lo mecánico) usando los de `.claude/agents/` (`implementador`, `probador`). Revisar su resultado en vez de escribir el código uno mismo.
- Acordar estructura/diseño antes de programar algo grande.
- Todo cambio va por PR para revisión. Se fusiona con squash: hasta ahora los merges reales son "Merge pull request", así que squash preferido a partir de ahora.
- No proponer otros stacks (FastAPI descartado; el prototipo FastAPI quedó solo como referencia de reglas, fuera del repo).
- Nunca escribir claves en el repo: las del entorno de prueba están en `despliegue/prueba/.env` (ignorado por git).
- No borrar el volumen de PostgreSQL del servidor de prueba sin OK explícito. Tras simular, borrar solo los datos de simulación: `envio_voto`, `envio`, `envio_estado`, `acta_foto`, `incidencia_historial`, `incidencia` y `constitucion_mesa`, y los ficheros de `/datos/actas` (decidido por Ramon el 2026-12-09).
- No tocar `elecciones.ramon-lab-ai.com` (otro proyecto de Ramon).

## Stack y carpetas
| Carpeta | Contenido |
|---|---|
| `servidor/` | Spring Boot 4.1.3, Java 21, Maven, JPA + Flyway, Kafka, PostgreSQL (H2 en dev/tests) |
| `movil/` | Angular 22 + Capacitor 8 (Android; iPhone vía web), cola local en IndexedDB y reenvío al recuperar cobertura, UUID por envío |
| `dashboard/` | Angular 22, panel de coordinación en directo (SSE) |
| `despliegue/prueba/` | Docker Compose del entorno de prueba y `simular.py` |
| `herramientas/` | `mesas_infoelectoral.py` (convierte el .DAT oficial en CSV de mesas) |
| `docs/` | Documentación de diseño |

Flujo: móvil -> API HTTP de ingesta (valida, responde 202) -> Kafka (tema `envios.entrada`, clave = código de mesa, 6 particiones, cola de rechazados `envios.rechazados`) -> consumidores -> PostgreSQL. El móvil nunca habla con Kafka; consulta `GET /envios/{uuid}/estado` (`ACEPTADO`, `GUARDADO`, `RECHAZADO`).

## Comandos
Servidor (`servidor/`):
```bash
docker compose up -d kafka                                  # Kafka local en :9092 (solo para ejecutar)
mvn spring-boot:run -Dspring-boot.run.profiles=dev          # H2 + datos demo, :8080
mvn test                                                    # Kafka embebido, sin Docker
```
Móvil (`movil/`) y dashboard (`dashboard/`), igual en ambos:
```bash
npm install
npm start          # ng serve en :4200 (con el servidor en dev)
npm test           # Vitest, no interactivo
npm run build      # producción; también build:dev y build:prueba
```
Solo móvil: `npm run sync` / `npm run sync:dev` (build + `cap sync android`), `npx cap open android`.
Entorno de prueba (`despliegue/prueba/`):
```bash
cp .env.ejemplo .env     # y rellenar claves
docker compose up -d --build
docker compose --profile apk run --rm apk                   # genera el APK
python3 simular.py --url http://localhost:8099/api --clave '<CLAVE_PRUEBA>' --fase todo --coordinacion-clave '<CLAVE_COORDINACION>'
```
Usuarios dev: `coordinacion`/`cambiar-esto`, `ana`/`clave-ana`, `luis`/`clave-luis`, `pedro`/`clave-pedro` (apoderado).

## Contexto detallado
- Dominio y reglas de negocio: @.claude/contexto/dominio.md
- Servidor de prueba, túnel y rendimiento: @.claude/contexto/entorno-prueba.md
- Historial de PRs y decisiones: @.claude/contexto/historial.md

## Documentación
- `docs/estructura.md`: estructura del sistema.
- `docs/dashboard.md`: diseño del panel, API y edición por coordinación.
- `docs/usuarios.md`: perfiles, apoderados, contraseñas y API de gestión.
- `docs/rendimiento.md`: ajustes, regla de escalado y medidas.
- `docs/costes-nube.md`: estimación de costes en AWS y Azure (alta disponibilidad solo unos días por elección y por pruebas).
- `docs/costes-proyecto.md` y `docs/propuesta-precios.md`: costes totales de Ramon y propuesta de precios (internos, fuera del material comercial).
- `docs/capturas/`: capturas del dashboard con la simulación completa.
- READMEs: `README.md`, `servidor/README.md` (API, validaciones, Kafka), `movil/README.md`, `despliegue/prueba/README.md`.
