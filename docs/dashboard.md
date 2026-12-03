# Dashboard de coordinación (diseño)

Panel web para coordinación: datos de todas las mesas en directo, agrupados por
circunscripción > concejo > mesa, mesas pendientes y reparto de escaños D'Hondt en caliente.

## Reglas electorales (Ley 14/1986 del Principado de Asturias)

- 45 diputados en 3 circunscripciones: Central 34, Occidental 6, Oriental 5 (jgpa.es, "Composición y elección").
- D'Hondt por circunscripción, barrera del 3 % de los votos válidos (candidaturas + blancos) de la circunscripción.
- El reparto en caliente se hace sobre los votos escrutados hasta ese momento.

## Datos maestros de mesas

- `servidor/src/main/resources/prueba/secciones-asturias-2023.csv`: las 832 secciones censales reales de Asturias
  en las elecciones del 28-M-2023 (municipales y autonómicas fueron el mismo día con las mismas mesas) y su censo
  (CER). Origen: ficheros por mesa del Ministerio del Interior (infoelectoral, `04202305_MESA`), agregados por sección
  en el proyecto público AtlasElectoral.
- El número de mesas de cada sección no viene en ese agregado: se estima con una mesa por cada 800 electores
  (sale 1.456 mesas; en 2023 hubo unas 1.440). Letra `U` si la sección tiene una sola mesa, `A`, `B`... si tiene varias.
- Para cargar las mesas oficiales exactas: descargar `04202305_MESA.zip` de infoelectoral.interior.gob.es en un
  navegador, y ejecutar `python3 herramientas/mesas_infoelectoral.py 09042305.DAT > servidor/src/main/resources/prueba/mesas-asturias.csv`.
  Si ese fichero existe, `DatosPrueba` lo usa en lugar de la estimación.
- Código de mesa: `33-<ine3>-<distrito>-<seccion>-<letra>`, p. ej. `33-044-01-001-U`.

## API (solo coordinación, prefijo `/coordinacion`)

### `GET /coordinacion/panel`

```json
{
  "version": 1234,                     // max(envio.id); cambia con cada envío guardado
  "generadoEn": "2026-05-24T21:03:00Z",
  "barreraConcejales": 5.0,            // barrera de la proyección municipal (LOREG art. 180)
  "candidaturas": [{"siglas": "PSOE", "nombre": "PSOE", "orden": 1}],
  "asturias": { ...Bloque, "escanos": {"PSOE": 19, "PP": 17} },
  "circunscripciones": [{
    "nombre": "Central", "escanosEnJuego": 34, "barrera": 3.0,
    ...Bloque,
    "reparto": {
      "escanos": {"PSOE": 15},
      "validos": 400000, "votosBarrera": 12000,
      "superanBarrera": ["PSOE", "PP"],
      "ultimoEscano": {"siglas": "VOX", "cociente": 10500.5},       // null si no hay votos
      "siguiente":    {"siglas": "PP", "cociente": 10300.0, "votosQueFaltan": 1200} // null si no aplica
    },
    "concejos": [{
      "nombre": "Oviedo", ...Bloque,
      "ine": "33044",                 // o null si el concejo no está en la tabla concejo
      "concejales": 27,               // concejales legales; null si no está en la tabla
      "repartoConcejales": {          // mismo formato que "reparto", con barrera 5.0; null si no hay concejales
        "escanos": {"PSOE": 12, "PP": 10}, "validos": 90000, "votosBarrera": 4500,
        "superanBarrera": ["PSOE", "PP"],
        "ultimoEscano": {"siglas": "PP", "cociente": 4100.5},
        "siguiente": {"siglas": "VOX", "cociente": 4000.0, "votosQueFaltan": 200}
      },
      "mesas": [{
        "codigo": "33-044-01-001-U", "colegio": "...", "censo": 812,
        "p14": 120, "p18": 300,       // votantes o null si no ha llegado
        "escrutinio": {"votantes": 540, "blancos": 5, "nulos": 3, "votos": {"PSOE": 200}, "version": 1,
                       "recibidoEn": "..."}   // o null
      }]
    }]
  }]
}
```

`Bloque` (totales de un ámbito): `mesas`, `censo`, `mesas14`, `censo14`, `votantes14`, `mesas18`, `censo18`,
`votantes18`, `mesasEscrutadas`, `censoEscrutado`, `votantes`, `blancos`, `nulos`, `votos` (siglas → votos).
En `concejos[]` la clave `mesas` es la lista de mesas (el número es su longitud); en Asturias y circunscripciones es el número.
La participación a una hora es `votantesHH / censoHH` (solo mesas que la han comunicado).

`votosQueFaltan`: votos que necesitaría `siguiente` para quitarle el último escaño a `ultimoEscano`
(con los votos de los demás fijos).

### Cálculo por ayuntamientos

En las autonómicas no se reparten escaños por concejo. Para cada concejo el panel añade una **proyección** de
concejales con los votos autonómicos escrutados: D'Hondt con barrera del 5 % de los votos válidos
(candidaturas + blancos) del municipio (LOREG art. 180) y el número legal de concejales, que sale de la tabla
`concejo` (migración `V3__concejo.sql`; `ine`, `nombre`, `concejales`). No es un resultado municipal.
La tabla `mesa` sigue guardando el nombre del concejo en texto y se une por nombre. Si un concejo no está en
la tabla, `ine`, `concejales` y `repartoConcejales` son `null`. `DatosPrueba` carga la tabla desde la 5.ª columna
de `prueba/concejos-asturias.csv` (concejales de 2023) y, en despliegues con mesas pero sin concejos, la completa
al arrancar.

### `GET /coordinacion/panel/eventos` (Server-Sent Events)

Con la cabecera `Authorization` (el navegador usa `fetch` con stream, no `EventSource`). Envía
`event: version` / `data: {"version": N}` al conectar y cada vez que cambia (como mucho una vez por segundo),
y un comentario `: ping` cada 20 s. El cliente vuelve a pedir `/coordinacion/panel` al recibir una versión nueva.

El servidor detecta cambios mirando `max(envio.id)` cada segundo, así funciona igual con varias instancias.
El panel calculado se guarda en memoria por versión.

### Ya existente

- `GET /coordinacion/mesas-pendientes?tipo=PARTICIPACION_14|PARTICIPACION_18|ESCRUTINIO`: mesas sin dato y
  teléfono de sus interventores.

## Web (`dashboard/`, Angular)

- Entrada con usuario de coordinación.
- Cabecera: % escrutado, participación 14 h y 18 h, estado de la conexión en directo, hora de la última actualización.
- Hemiciclo de 45 escaños (mayoría 23) y tarjetas por circunscripción con escaños, % de voto, barrera,
  último escaño y votos que le faltan al siguiente.
- Árbol circunscripción > concejo > mesa con progreso, búsqueda y filtro de pendientes.
- Pestaña Ayuntamientos: buscador de concejo, ficha con escrutado, participación, votos por candidatura y
  proyección de concejales (barrera 5 %), y tabla resumen de los 78 concejos ordenable.
- Pendientes por tipo con interventor y teléfono.
- En el entorno de prueba se sirve en el puerto `PUERTO_DASHBOARD` (8100) con nginx, que reenvía `/api/` al servidor.
