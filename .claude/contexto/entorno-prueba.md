# Entorno de prueba

## Servidor
"server-chino" (Debian 13, Docker) de Ramon, IP LAN 192.168.1.129. Claude accede por el conector MCP `server-chino`: `resumen` (empezar por aquí), `leer` (solo lectura) y `ejecutar` (root, con aprobación cada vez; corta a 60 s, usar `systemd-run` para comandos largos).

## Despliegue
- Ruta: `/home/rsobrino/Documentos/Contenedores/interventores-prueba/repo/despliegue/prueba` (proyecto compose `interventores-prueba`). Detalle en `despliegue/prueba/README.md`.
- Git allí como root con `git -c safe.directory='*' ...` y después `chown -R rsobrino` sobre el repo.
- Puertos: 8099 (web de la app, `/api` y `/descargas` con `interventores-prueba.apk`) y 8100 (panel de coordinación).
- Claves en `despliegue/prueba/.env` (ignorado por git; nunca escribirlas en el repo).
- No borrar el volumen de PostgreSQL sin OK explícito de Ramon (`docker compose down -v` lo borra). Tras simular, borrar solo los datos de simulación: `envio_voto`, `envio`, `envio_estado`, `acta_foto`, `incidencia_historial`, `incidencia` y `constitucion_mesa`, y los ficheros de `/datos/actas` (decidido por Ramon el 2026-12-09).

## Túnel Cloudflare
`cloudflared` en server-chino, gestionado desde el panel de Cloudflare; solo Ramon añade hostnames.
- https://interventores.ramon-lab-ai.com -> 8099
- https://coordinacion.ramon-lab-ai.com -> 8100
- `URL_PUBLICA` admite lista separada por comas (túnel y IP local); el APK elige la primera que responde `/api/salud`. Al cambiarla hay que reconstruir y regenerar el APK.
- `CORS_ORIGENES_EXTRA` debe incluir los dominios del túnel.
- Cloudflare devuelve 403 a clientes que no son navegador: `simular.py` solo contra la IP local (`http://localhost:8099/api` o `http://192.168.1.129:8099/api`).
- NO tocar `elecciones.ramon-lab-ai.com` -> localhost:8095: es otro proyecto de Ramon (mapa-electoral).

## Rendimiento (`docs/rendimiento.md`)
- Simulación completa: 1.443 mesas, 8.658 envíos.
- Medido en server-chino con PostgreSQL el 2026-12-03 (docs/rendimiento.md recoge otras medidas: 59 s en H2 y 72 s en PostgreSQL). Antes: ~10 min (panel N+1 y un solo consumidor). Tras el PR #7 (concurrencia 6, panel recalculado en segundo plano cada 2 s): 101 s y GET del panel con mediana de 46 ms.
- Escalar: instancias x `KAFKA_CONCURRENCIA` <= 6 particiones de `envios.entrada`. Subir particiones antes de la noche electoral, nunca durante (se pierde el orden por mesa).

## Pendiente de probar
SASL/SSL con Kafka gestionado en producción (`KAFKA_SECURITY_PROTOCOL`, `KAFKA_SASL_MECHANISM`, `KAFKA_SASL_JAAS`).
