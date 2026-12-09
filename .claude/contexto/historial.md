# Historial de PRs y decisiones

Reconstruido con `git log`. Todos los merges reales son "Merge pull request" (no squash). El #5 no aparece como merge en git: su contenido llegó dentro de los PR #3/#6 (ayuntamientos).

| PR | Rama | Qué hizo |
|---|---|---|
| #1 | claude/app-movil | Servidor central Spring Boot, documento de estructura y app móvil Angular + Capacitor con cola local, CORS. |
| #2 | kafka-ingesta | Ingesta asíncrona con Kafka (`envios.entrada`, reintentos, rechazados), estado del envío; clave de PostgreSQL fuera del compose. |
| #3 | claude/project-thread-atxe9g | Cálculo por ayuntamientos: resultados por concejo y proyección de concejales (luego sustituida por escrutinio municipal real). |
| #4 | claude/project-thread-kcbqr7 | Entorno de prueba (Docker Compose, simulador, APK) y dashboard de coordinación en directo con D'Hondt. |
| #5/#6 | claude/project-thread-kcbqr7 | Mesas y locales oficiales del BOPA, participación a las 12 y 16 h, y dos escrutinios por mesa (autonómico y municipal). |
| #7 | claude/project-thread-kcbqr7 | Paralelización de la ingesta (concurrencia 6), panel fuera del camino caliente y capturas del dashboard. |
| #8 | claude/project-thread-kcbqr7 | Edición de datos por coordinación con bloqueo para el interventor; móvil en solo lectura y 409; dashboard para editar. |
| #9 | claude/project-thread-kcbqr7 | Apoderados, gestión de usuarios (server, móvil y pestaña del dashboard), cambio de clave obligatorio y una mesa por interventor. |
| #20 | claude/project-thread-09p4zs | Coordinadores por zona (Juntas Electorales de Zona), constitución de mesa, incidencias, participación frente a 2023, semáforo de cobertura, documentos para coordinación; capturas y dossier con posicionamiento. |
| #10 | claude/project-thread-kcbqr7 | Edificio (local) y localidad en usuarios; APK con varias URLs (túnel Cloudflare y red local); `CORS_ORIGENES_EXTRA`. |

Merges en git (orden cronológico inverso): #10 321387e, #9 055cb06, #8 eaceff3, #7 01ac34e, #6 1a19bca, #3 afc691b, #4 85a7c42, #2 17aa197, #1 23cf7e8.

## Decisiones de Ramon (2026-12-03)
- Stack: Spring Boot, Angular, Capacitor y PostgreSQL. FastAPI descartado (el prototipo quedó solo como referencia de reglas, fuera del repo).
- Kafka: Ramon eligió la opción B (con Kafka) frente a la opción sin Kafka.
- Monorepo (servidor, movil, dashboard, despliegue, docs).
- Dos escrutinios por mesa (autonómico y municipal) y participación a las 12, 14, 16 y 18 h.
- Edición por coordinación bloqueante, sin desbloqueo.
- Apoderados por concejo y gestión de usuarios con clave temporal mostrada en pantalla (sin email/SMS) y cambio obligatorio.
- Un interventor, como mucho una mesa.
- Acceso por red local más túnel Cloudflare.
- Nota: Ramon dijo "provinciales"; se interpretó como autonómicas (Asturias es uniprovincial).

## Decisiones de Ramon (2026-12-09)
- Se añaden coordinadores por zona (antes no había roles intermedios), con zonas por Juntas Electorales de Zona y editables.
- Coordinación (central y de zona) ve los documentos que suben interventores y apoderados.
