# Dominio: reglas de negocio

## Elecciones
- Autonómicas de Asturias (Junta General del Principado) concurrentes con las municipales. Nota: Ramon dijo "provinciales" y se interpretó como autonómicas (Asturias es uniprovincial).
- Junta General: 45 escaños en tres circunscripciones: Central 34, Occidental 6, Oriental 5.
- Reparto por D'Hondt entre las candidaturas con al menos el 3 % de los votos válidos (candidaturas + blancos) de la circunscripción (Ley 14/1986).
- Concejales: D'Hondt por ayuntamiento con barrera del 5 %.

## Dos escrutinios por mesa
Tipos en `servidor/src/main/java/es/interventores/servidor/dominio/TipoEnvio.java`:
`PARTICIPACION_12`, `PARTICIPACION_14`, `PARTICIPACION_16`, `PARTICIPACION_18`, `ESCRUTINIO` (autonómico; el nombre se conserva por compatibilidad) y `ESCRUTINIO_MUNICIPAL` (candidaturas propias del concejo de la mesa).
- La participación (12, 14, 16 y 18 h) es única y común a ambas elecciones.
- No proyectar concejales desde el voto autonómico: `repartoConcejales` sale del escrutinio municipal real.

## Validaciones de un envío
- La mesa debe ser del usuario (403 si no); mesa inexistente 404.
- Votantes <= censo de la mesa.
- Participación: solo votantes. Escrutinio: blancos, nulos y todas las candidaturas obligatorios; candidaturas + blancos + nulos = votantes.
- Idempotencia por `uuidCliente`: repetido y guardado = 200 `duplicado=true`; uuid usado con otros datos = 409.
- Una corrección es un envío con uuid nuevo para la misma mesa y tipo: versión 2, 3... Nunca se modifica ni borra; se usa la versión más alta.

## Roles (ver `docs/usuarios.md`)
- Interventor: como mucho una mesa (cambiable por coordinación); varias personas pueden compartir mesa. Índice único `ux_asignacion_interventor` en la migración V7.
- Apoderado: uno o varios concejos; envía datos de cualquier mesa de ellos. En datos de prueba, usuario `a` + código INE (p. ej. `a33044`).
- Coordinador de zona (`COORDINADOR_ZONA`): una o varias zonas; ve y gestiona solo sus mesas, usuarios, incidencias y documentos; sin hemiciclo (`resultados: null`). Zonas por defecto = 18 Juntas Electorales de Zona (partidos judiciales, Ley 1/1989), editables por coordinación central. Diseño en `docs/zonas-y-jornada.md`.
- Coordinación: panel con resultados en directo, hemiciclo, D'Hondt autonómico por circunscripción, concejales por ayuntamiento, mesas pendientes, edición de datos y gestión de usuarios. Las claves temporales se muestran en pantalla (no se envían por email ni SMS) y el usuario debe cambiarlas al entrar (login con token restringido hasta cambiarla).

## Edición por coordinación (`docs/dashboard.md`)
- Un dato (mesa, tipo) cuyo envío vigente es de coordinación queda bloqueado para interventores y apoderados.
- Al interventor se le responde 409; si su envío ya estaba en cola, queda `RECHAZADO`.
- Coordinación puede volver a corregir siempre. No hay desbloqueo.

## Datos de mesas
- Fuente: BOPA núm. 197 de 12-10-2026 (Cód. 2026-08339), con local y dirección. CSV de prueba: `servidor/src/main/resources/prueba/mesas-asturias.csv` (1.443 mesas, 78 concejos; también `concejos-asturias.csv` y `secciones-asturias-2023.csv`).
- El censo por mesa es una estimación: censo de la sección en 2023 repartido entre sus mesas (secciones del repo público javimunozrodriguez/AtlasElectoral).
- infoelectoral.interior.gob.es está tras Cloudflare: descargar el fichero en navegador. `herramientas/mesas_infoelectoral.py` convierte el `.DAT` oficial en CSV.
- Código de mesa: `33-<ine>-<distrito>-<seccion>-<letra>` (letra `U` si la sección tiene una sola mesa).

## Jornada (`docs/zonas-y-jornada.md`)
- Constitución de mesa (`POST /constitucion`), incidencias (`POST /incidencias`, estados ABIERTA/EN_GESTION/RESUELTA), semáforo de cobertura (verde/ámbar/rojo) y documentos (`acta_foto` con tipos CONSTITUCION, INCIDENCIA y OTRO). Síncronos, fuera de Kafka.
- Comparativa con Autonómicas 2023: cierre real por concejo (SADEI); a las 14 y 18 h solo el avance oficial de toda Asturias (36,16 % y 50,66 %); 12 y 16 h sin referencia.
