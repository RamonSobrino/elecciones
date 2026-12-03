# Rendimiento de la ingesta y del panel

## Qué hace el servidor con un envío

`POST /envios` valida y publica en Kafka (`envios.entrada`, 6 particiones, clave = código de mesa) y responde 202.
Un consumidor (`ConsumidorEnvios`) lo guarda: bloquea la fila de la mesa (`SELECT ... FOR UPDATE`), numera la versión
y escribe el envío. El evento `envios.procesados` se publica sin esperar al broker.

## Ajustes

| Variable | Propiedad | Defecto | Qué hace |
|---|---|---|---|
| `KAFKA_CONCURRENCIA` | `interventores.kafka.concurrencia` | 6 | Hilos consumidores de `envios.entrada` por instancia |
| `DB_POOL` | `spring.datasource.hikari.maximum-pool-size` | 20 | Conexiones a la base por instancia |
| `PANEL_INTERVALO_MS` | `interventores.panel.intervalo-ms` | 2000 | Intervalo mínimo entre cálculos del panel (0 = al pedirlo, solo para pruebas) |

El orden por mesa se mantiene: cada partición la lee un solo hilo y la clave es la mesa. Los topics de reintento usan
un hilo cada uno (`interventores.kafka.concurrencia-reintentos`).

## Regla de escalado

**instancias x `KAFKA_CONCURRENCIA` <= particiones de `envios.entrada` (6).** Un hilo de más no tiene partición que
leer. Con 1 instancia y 6 hilos se usan todas; con 2 instancias, 3 hilos cada una; con 3, 2 cada una.
Para pasar de 6 hay que subir las particiones del topic **antes de la noche electoral, no durante**: cambiar las
particiones reparte las claves de otra manera y se pierde el orden por mesa de lo que ya esté en cola.

Mantén `DB_POOL` por encima de `KAFKA_CONCURRENCIA` más las peticiones simultáneas de la API (y vigila el
`max_connections` de PostgreSQL: instancias x `DB_POOL`).

## Panel de coordinación

El panel se calcula en segundo plano, como mucho una vez cada `PANEL_INTERVALO_MS` y solo si cambió `max(envio.id)`,
con consultas de conjunto (envíos vigentes y votos en dos consultas, sin cargar entidades). `GET /coordinacion/panel`
devuelve el último calculado al instante (solo la primera vez se calcula en la petición) y el flujo SSE anuncia la
versión de ese panel, así ningún cliente pide uno más viejo que lo anunciado. `GET /resultados` usa las mismas
consultas de conjunto. Otros ahorros por envío: las siglas de candidaturas se guardan en memoria
(`CacheCandidaturas`; hay que invalidarla si se cargan candidaturas nuevas) y la asignación de la mesa se
comprueba con un `exists` en vez de cargar las mesas del interventor.

## Medidas

Simulación completa (`despliegue/prueba/simular.py`, 1.443 interventores, 8.658 envíos, 20 hilos) con 3 paneles
abiertos (SSE + `GET /coordinacion/panel` en cada versión). Se mide desde el inicio de la simulación hasta que el panel
muestra 1.443 mesas escrutadas y 1.443 municipales. Servidor en un solo proceso (`-Xmx640m`), Kafka de un nodo, en un
equipo de 4 núcleos (simulador, Kafka y base de datos comparten máquina).

| Base de datos | Antes | Después | Entrada de la API |
|---|---|---|---|
| H2 | 103 s | 59 s | 54 s / 57 s |
| PostgreSQL 17 | 141 s | 72 s | 61 s / 71 s |

Después, el consumidor va al ritmo de la API (el cuello es el propio simulador). Con la base remota y recursos más
justos que en esta prueba, los números absolutos serán peores; lo relevante es que el consumo ya no depende de
cuántos paneles haya abiertos.
