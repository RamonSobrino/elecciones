# Dashboard de coordinación (diseño)

Panel web para coordinación: datos de todas las mesas en directo, agrupados por
circunscripción > concejo > mesa, mesas pendientes y reparto de escaños D'Hondt en caliente.

## Reglas electorales (Ley 14/1986 del Principado de Asturias)

- 45 diputados en 3 circunscripciones: Central 34, Occidental 6, Oriental 5 (jgpa.es, "Composición y elección").
- D'Hondt por circunscripción, barrera del 3 % de los votos válidos (candidaturas + blancos) de la circunscripción.
- El reparto en caliente se hace sobre los votos escrutados hasta ese momento.

## Dos elecciones el mismo día

Las autonómicas y las municipales se celebran el mismo día en las mismas mesas, y cada mesa tiene **dos escrutinios
separados** (la participación de las 12, 14, 16 y 18 h es una sola lectura común):

- **Autonómico** (`tipo: ESCRUTINIO`, se conserva el nombre por compatibilidad): candidaturas autonómicas
  (`candidatura.eleccion = AUTONOMICA`), D'Hondt por circunscripción con barrera del 3 %.
- **Municipal** (`tipo: ESCRUTINIO_MUNICIPAL`): candidaturas propias de cada concejo
  (`candidatura.eleccion = MUNICIPAL`, `concejo_id`; las siglas pueden repetirse entre concejos). Los concejales se
  reparten por D'Hondt con barrera del 5 % de los votos válidos del municipio (LOREG art. 180).

El escrutinio municipal tiene las mismas reglas que el autonómico (votos de todas las candidaturas del concejo de la
mesa, blancos y nulos, suma = votantes, votantes <= censo). Una sigla que no es municipal de ese concejo, o un
concejo sin candidaturas municipales, da 422.

## Datos maestros de mesas

- Fuente: relación de secciones, mesas y locales electorales del BOPA núm. 197 de 12-10-2026 (Cód. 2026-08339,
  https://www.asturias.es/bopa/2026/10/12/2026-08339.pdf), para las elecciones generales del 29-N-2026.
- `servidor/src/main/resources/prueba/mesas-asturias.csv`: las 1.443 mesas oficiales. Cabecera
  `ine;distrito;seccion;mesa;censo;local;direccion;localidad`. El censo por mesa es una **estimación**: el censo de
  la sección en 2023 repartido entre sus mesas (el BOPA no publica el censo por mesa). Algunas mesas no traen
  dirección o localidad en la fuente: se guardan como `null`.
- El nombre de la mesa es su código oficial (distrito, sección, letra), pero cada mesa se ubica en un local con nombre
  propio (colegio, casa de cultura, ayuntamiento...): `colegio` es el nombre del local, y `direccion` y `localidad`
  dicen dónde está. Se guardan en la tabla `mesa` (columnas `direccion` y `localidad`, migración V4).
- Respaldo: si no existe `mesas-asturias.csv`, `DatosPrueba` estima las mesas desde
  `secciones-asturias-2023.csv` (832 secciones censales reales del 28-M-2023 con su censo): una mesa por cada 800
  electores (1.456 mesas), colegio genérico "Local de la sección ..." y sin dirección ni localidad.
- Código de mesa: `33-<ine3>-<distrito>-<seccion>-<letra>`, p. ej. `33-001-01-001-B` (Allande, Berducedo). Letra `U`
  si la sección tiene una sola mesa, `A`, `B`... si tiene varias.

## API (solo coordinación, prefijo `/coordinacion`)

### `GET /coordinacion/panel`

```json
{
  "version": 1234,                     // suma de max(id) de envio, acta_foto, constitucion_mesa e incidencia_historial
  "perfil": "COORDINACION",            // o COORDINADOR_ZONA (el panel llega ya filtrado a sus zonas)
  "generadoEn": "2026-05-24T21:03:00Z",
  "barreraConcejales": 5.0,            // barrera de los concejales (LOREG art. 180)
  "candidaturas": [{"siglas": "PSOE", "nombre": "PSOE", "orden": 1}],   // solo las AUTONÓMICAS
  "asturias": { ...Bloque, "escanos": {"PSOE": 19, "PP": 17} },   // "escanos" solo para coordinación central; ver "Zonas y jornada"
  "resultados": {"escanos": {"PSOE": 19}},   // null para COORDINADOR_ZONA
  "zonas": [ ... ],                    // ver "Zonas y jornada"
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
      "candidaturasMunicipales": [{"siglas": "PSOE", "nombre": "PSOE", "orden": 1},
                                  {"siglas": "AV", "nombre": "Agrupación vecinal de Oviedo", "orden": 7}],
      "municipal": {                  // totales del escrutinio MUNICIPAL del concejo
        "mesasEscrutadas": 120, "censoEscrutado": 90000, "votantes": 52000, "blancos": 400, "nulos": 300,
        "votos": {"PSOE": 20000, "AV": 3000}   // todas las candidaturas municipales (0 si no hay datos)
      },
      "repartoConcejales": {          // REAL, calculado con "municipal"; mismo formato que "reparto", barrera 5.0; null si no hay concejales
        "escanos": {"PSOE": 12, "PP": 10}, "validos": 90000, "votosBarrera": 4500,
        "superanBarrera": ["PSOE", "PP"],
        "ultimoEscano": {"siglas": "PP", "cociente": 4100.5},
        "siguiente": {"siglas": "VOX", "cociente": 4000.0, "votosQueFaltan": 200}
      },
      "mesas": [{
        "codigo": "33-001-01-001-B", "colegio": "EDIFICIO ESCOLAR DE BERDUCEDO",
        "localidad": "BERDUCEDO", "direccion": "BERDUCEDO S/N, 33887 ALLANDE",   // pueden ser null
        "censo": 352,
        "p12": 40, "p14": 80, "p16": 120, "p18": null,   // votantes o null si no ha llegado
        "escrutinio": {"votantes": 540, "blancos": 5, "nulos": 3, "votos": {"PSOE": 200}, "version": 1,
                       "recibidoEn": "...", "porCoordinacion": false},  // autonómico, o null
        "escrutinioMunicipal": {"votantes": 538, "blancos": 4, "nulos": 3, "votos": {"PSOE": 190, "AV": 40},
                                "version": 1, "recibidoEn": "...", "porCoordinacion": false},  // mismo formato, con siglas municipales; o null
        "fijadosPorCoordinacion": ["PARTICIPACION_12", "ESCRUTINIO"]   // tipos cuyo dato vigente puso coordinación; [] si ninguno
      }]
    }]
  }]
}
```

`Bloque` (totales de un ámbito): `mesas`, `censo`, y para cada hora de participación (12, 14, 16 y 18) `mesasHH`,
`censoHH` y `votantesHH` (p. ej. `mesas12`, `censo12`, `votantes12`), `mesasEscrutadas`, `censoEscrutado`, `votantes`, `blancos`, `nulos`, `votos` (siglas → votos; todo ello del escrutinio autonómico),
y `mesasEscrutadasMunicipal` y `censoEscrutadoMunicipal` (mesas con escrutinio municipal y su censo; los votos
municipales solo se suman por concejo, en `municipal`, porque las candidaturas son distintas en cada uno).
En `concejos[]` la clave `mesas` es la lista de mesas (el número es su longitud); en Asturias y circunscripciones es el número.
La participación a una hora es `votantesHH / censoHH` (solo mesas que la han comunicado).

`votosQueFaltan`: votos que necesitaría `siguiente` para quitarle el último escaño a `ultimoEscano`
(con los votos de los demás fijos).

### Zonas y jornada (migración V9)

Detalle del diseño en `docs/zonas-y-jornada.md`. Claves añadidas al panel:

```json
{
  "asturias": {
    "constitucion": {"constituidas": 1, "noConstituidas": 0, "sinDato": 2},
    "cobertura": {"verde": 2, "ambar": 0, "rojo": 1},
    "incidencias": {"total": 3, "abiertas": 2, "abiertasAltas": 1,
      "porEstado": {"ABIERTA": 1, "EN_GESTION": 1, "RESUELTA": 1},
      "porGravedad": {"BAJA": 1, "MEDIA": 1, "ALTA": 1},
      "abiertasPorGravedad": {"BAJA": 0, "MEDIA": 1, "ALTA": 1}},
    "comparativa": {"eleccion": "Autonómicas 2023", "horas": [
      {"hora": "12", "actual": 20.0, "referencia": 22.0, "diferencia": -2.0, "mesasInformadas": 1},
      {"hora": "14"}, {"hora": "16"}, {"hora": "18"}, {"hora": "FINAL"}]}
  },
  "zonas": [{
    "id": 10, "codigo": "JEZ-10", "nombre": "Oviedo", "orden": 10,
    "...Bloque": "...", "constitucion": {}, "cobertura": {}, "incidencias": {}, "comparativa": {},
    "concejos": [{"ine": "33044", "nombre": "Oviedo"}]
  }]
}
```

- Los cuatro bloques (`constitucion`, `cobertura`, `incidencias`, `comparativa`) aparecen en `asturias`, en cada
  circunscripción, en cada concejo y en cada zona, y se suman por el ámbito visible.
- `comparativa.horas` incluye 12, 14, 16, 18 y `FINAL`. El valor actual usa solo las mesas informadas; la referencia
  suma solo los concejos con al menos una mesa informada y con dato de referencia (`null` si no hay). Porcentajes con
  2 decimales.
- Por mesa: `constitucion` (`CONSTITUIDA`, `NO_CONSTITUIDA`, `SIN_DATO`), `cobertura` (`VERDE`, `AMBAR`, `ROJO`),
  `motivo` (texto), `incidenciasAbiertas` (las no `RESUELTA`) y `actas` con los 5 tipos.
- Cobertura: VERDE = mesa constituida o interventor que ya ha entrado; ÁMBAR = interventor que no ha entrado o solo
  apoderado; ROJO = nadie asignado. `ultimo_acceso` se actualiza en el login.
- Coordinador de zona: el panel solo contiene sus zonas/concejos, `resultados` es `null`, `reparto` de las
  circunscripciones es `null` y `asturias` no lleva `escanos`.

Nuevos endpoints (todos filtrados por ámbito; 403 «Fuera de tu zona» si se pide algo ajeno):
`GET/POST /coordinacion/zonas`, `PUT/DELETE /coordinacion/zonas/{id}`, `PUT /coordinacion/zonas/{id}/concejos`,
`POST /coordinacion/zonas/restablecer` (solo central), `GET /coordinacion/incidencias`,
`PUT /coordinacion/incidencias/{id}`, `GET /coordinacion/cobertura`, `GET /coordinacion/documentos`,
`PUT /usuarios/{id}/zonas`. Para el móvil: `POST /constitucion`, `POST /incidencias`, `GET /mis-incidencias`.

### Cálculo por ayuntamientos

`repartoConcejales` **ya no es una proyección**: sale del escrutinio municipal real del concejo (`municipal.votos` y
`municipal.blancos`): D'Hondt con barrera del 5 % de los votos válidos (candidaturas + blancos) del municipio
(LOREG art. 180) y el número legal de concejales, que sale de la tabla `concejo` (migración `V3__concejo.sql`;
`ine`, `nombre`, `concejales`). El voto autonómico ya no interviene, y el reparto autonómico tampoco depende del municipal.
Las candidaturas municipales se guardan en `candidatura` (migración `V5`: `eleccion`, `concejo_id`).
La tabla `mesa` sigue guardando el nombre del concejo en texto y se une por nombre. Si un concejo no está en
la tabla, `ine`, `concejales` y `repartoConcejales` son `null`. `DatosPrueba` carga la tabla desde la 5.ª columna
de `prueba/concejos-asturias.csv` (concejales de 2023) y, en despliegues con mesas pero sin concejos, la completa
al arrancar.

### `GET /coordinacion/panel/eventos` (Server-Sent Events)

Con la cabecera `Authorization` (el navegador usa `fetch` con stream, no `EventSource`). Envía
`event: version` / `data: {"version": N}` al conectar y cada vez que cambia (como mucho una vez por segundo),
y un comentario `: ping` cada 20 s. El cliente vuelve a pedir `/coordinacion/panel` al recibir una versión nueva.

El panel se calcula en segundo plano (como mucho cada `interventores.panel.intervalo-ms`, 2000 por defecto, y solo si
cambió la versión, un login nuevo o una edición de zonas/usuarios; estos dos últimos recalculan sin cambiar la
`version` anunciada; la vista por ámbito se cachea por versión) y las peticiones reciben el último calculado. El servidor anuncia la versión del panel ya
calculado, así que un cliente nunca pide un panel más viejo que la versión anunciada. Funciona igual con varias
instancias (cada una calcula el suyo). Ver `docs/rendimiento.md`.

### Ya existente

- `GET /coordinacion/mesas-pendientes?tipo=PARTICIPACION_12|PARTICIPACION_14|PARTICIPACION_16|PARTICIPACION_18|ESCRUTINIO|ESCRUTINIO_MUNICIPAL|CONSTITUCION`
  (el parámetro es texto; filtrado por el ámbito del usuario):
  mesas sin dato (con `codigo`, `concejo`, `colegio`, `localidad`) y los contactos de cada una
  (`interventores: [{nombre, telefono, perfil}]`): primero sus interventores y después los apoderados de su concejo
  (`perfil` = `INTERVENTOR` o `APODERADO`; `nombre` incluye los apellidos). Solo usuarios activos.
- `GET /mis-mesas` (app móvil): cada mesa lleva también `localidad`, `direccion` y `candidaturasMunicipales`
  (`[{siglas, nombre, orden}]` de su concejo); `candidaturas` sigue siendo la lista autonómica. Además lleva
  `bloqueados` (tipos fijados por coordinación, p. ej. `["PARTICIPACION_14", "ESCRUTINIO"]`; `[]` si ninguno) y
  `datosCoordinacion`: `{"<TIPO>": {votantes, votosBlancos, votosNulos, votosCandidaturas: {siglas: n}}}` con los
  valores que puso coordinación (`{}` si ninguno). La raíz lleva además `perfil` y `concejos` (`[{ine, nombre}]`, solo
  para apoderados): un apoderado recibe todas las mesas de sus concejos. Ver `docs/usuarios.md`.
- `GET /resultados` (solo coordinación central; un coordinador de zona recibe 403): cada mesa lleva `participacion12`, `participacion14`, `participacion16` y `participacion18`,
  `votantesEscrutinio` y `votantesEscrutinioMunicipal`. Los totales y escaños son los autonómicos.

### Fotos de las actas

Ver `docs/actas.md`. Para el panel:

- `GET /coordinacion/panel`: cada mesa lleva `"actas": {"ESCRUTINIO": n, "ESCRUTINIO_MUNICIPAL": m, "CONSTITUCION": c,
  "INCIDENCIA": i, "OTRO": o}` (0 si no hay fotos). `version` = suma de `max(id)` de `envio`, `acta_foto`,
  `constitucion_mesa` e `incidencia_historial`.
- `GET /coordinacion/documentos` (paginado, con filtros) y `POST /documentos`: ver `docs/actas.md`.
- `GET /coordinacion/actas?mesa=<codigo>` -> `[{id, mesa, tipo, usuario, nombre, perfil, bytes, contentType,
  creadaEnMovil, recibidaEn}]`, por tipo y `recibidaEn`.
- `GET /coordinacion/actas/{id}/imagen` -> los bytes con su `Content-Type` (`Cache-Control: private, max-age=3600`).
  Hay que pedirla con `fetch` y `Authorization` y mostrarla como blob URL.

## Edición por coordinación

Coordinación puede introducir o corregir desde el dashboard cualquier dato de una mesa (participación 12/14/16/18 h,
escrutinio autonómico o municipal) cuando el interventor no puede. Lo envía por el mismo `POST /envios` con su token
(el dashboard genera el `uuidCliente`, `creadoEnMovil` y, opcional, `observaciones` con el motivo) y pasa las mismas
validaciones que un envío de interventor.

**Regla de bloqueo.** Un dato (mesa, tipo) está *fijado por coordinación* si su envío vigente (el de versión más alta)
lo hizo un usuario de coordinación. Mientras lo esté:

- Un interventor que intente enviar ese mismo (mesa, tipo) recibe `409` con
  `{"errores": ["Este dato lo ha introducido coordinación y ya no se puede modificar desde la app."]}`.
- Los demás tipos de esa mesa siguen abiertos para el interventor.
- Coordinación puede volver a corregirlo cuantas veces quiera (cada envío sube la versión).
- La comprobación se repite al guardar, bajo el bloqueo de la mesa: si el envío del interventor se aceptó antes de
  que llegara el de coordinación y se procesa después, queda `RECHAZADO` sin reintentos y
  `GET /envios/{uuid}/estado` devuelve ese mensaje en `motivo`.
- Un reintento idempotente de un `uuidCliente` ya guardado sigue devolviendo lo guardado (200), no es un cambio.

El panel marca los datos fijados (`fijadosPorCoordinacion`, `porCoordinacion`) y `GET /mis-mesas` los expone
(`bloqueados`, `datosCoordinacion`) para que la app los muestre en solo lectura.

## Web (`dashboard/`, Angular)

- Entrada con usuario de coordinación.
- Cabecera: % escrutado, participación a las 12, 14, 16 y 18 h, estado de la conexión en directo, hora de la última actualización.
- Hemiciclo de 45 escaños (mayoría 23) y tarjetas por circunscripción con escaños, % de voto, barrera,
  último escaño y votos que le faltan al siguiente.
- Árbol circunscripción > concejo > mesa con progreso, búsqueda y filtro de pendientes.
- Pestaña Ayuntamientos: buscador de concejo, ficha con escrutado, participación, votos por candidatura y
  reparto de concejales con el escrutinio municipal (barrera 5 %), y tabla resumen de los 78 concejos ordenable.
- Pendientes por tipo con interventor y teléfono.
- En el entorno de prueba se sirve en el puerto `PUERTO_DASHBOARD` (8100) con nginx, que reenvía `/api/` al servidor.
