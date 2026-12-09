# Coordinadores por zona y seguimiento de la jornada

Diseño de cinco ampliaciones pedidas por Ramon el 2026-12-09:

1. **Coordinadores por zona**: zonas predefinidas según las Juntas Electorales de Zona de Asturias y editables desde
   el panel; cada coordinador de zona ve y gestiona solo las mesas de sus zonas.
2. **Confirmación de mesa constituida** (apertura de la mesa).
3. **Incidencias en directo** desde la mesa hasta coordinación, con estado y respuesta.
4. **Participación comparada con 2023** a la misma hora.
5. **Semáforo de cobertura**: mesas sin interventor, solo con apoderado o con interventor que no ha entrado.
6. **Documentos**: coordinación (central y de zona) ve todos los documentos que suben interventores y apoderados
   (actas de escrutinio, acta de constitución, fotos de incidencias y otros documentos).

Las reglas existentes no cambian: idempotencia por `uuidCliente`, bloqueo por edición de coordinación, una mesa por
interventor, fotos fuera de Kafka.

## 1. Zonas

### Zonas por defecto: Juntas Electorales de Zona
En Asturias hay **18 Juntas Electorales de Zona**, una por partido judicial (LOREG art. 11; su ámbito es el del
partido judicial). Los concejos de cada partido judicial salen de la Ley del Principado 1/1989, de 18 de abril
(BOE-A-1989-11182), y suman los 78 concejos:

| Código | Zona (sede) | Concejos |
|---|---|---|
| JEZ-01 | Cangas del Narcea | Cangas del Narcea, Degaña, Ibias |
| JEZ-02 | Lena | Aller, Lena, Quirós |
| JEZ-03 | Cangas de Onís | Amieva, Cangas de Onís, Onís, Parres, Ponga, Ribadesella |
| JEZ-04 | Avilés | Avilés, Castrillón, Corvera de Asturias, Gozón, Illas |
| JEZ-05 | Grado | Belmonte de Miranda, Grado, Proaza, Salas, Somiedo, Teverga, Yernes y Tameza |
| JEZ-06 | Siero | Bimenes, Noreña, Sariego, Siero |
| JEZ-07 | Castropol | Castropol, El Franco, Grandas de Salime, Pesoz, San Martín de Oscos, San Tirso de Abres, Santa Eulalia de Oscos, Tapia de Casariego, Taramundi, Vegadeo, Villanueva de Oscos |
| JEZ-08 | Gijón | Carreño, Gijón |
| JEZ-09 | Laviana | Caso, Laviana, San Martín del Rey Aurelio, Sobrescobio |
| JEZ-10 | Oviedo | Llanera, Oviedo, Las Regueras, Ribera de Arriba, Santo Adriano |
| JEZ-11 | Llanes | Cabrales, Llanes, Peñamellera Alta, Peñamellera Baja, Ribadedeva |
| JEZ-12 | Mieres | Mieres, Morcín, Riosa |
| JEZ-13 | Langreo | Langreo |
| JEZ-14 | Tineo | Allande, Tineo |
| JEZ-15 | Valdés (Luarca) | Boal, Coaña, Illano, Navia, Valdés, Villayón |
| JEZ-16 | Pravia | Candamo, Cudillero, Muros de Nalón, Pravia, Soto del Barco |
| JEZ-17 | Villaviciosa | Caravia, Colunga, Villaviciosa |
| JEZ-18 | Piloña | Cabranes, Nava, Piloña |

Fichero: `servidor/src/main/resources/zonas/juntas-electorales-zona-asturias.csv` (`ine;zona_codigo;zona_nombre`).

### Modelo (migración V9)
- `zona(id, codigo VARCHAR(30) UNIQUE, nombre VARCHAR(100) UNIQUE, orden INT)`.
- `concejo.zona_id BIGINT NULL REFERENCES zona(id)`: un concejo pertenece como mucho a una zona.
- `coordinador_zona(interventor_id, zona_id)` PK compuesta: un coordinador de zona puede tener una o varias zonas.
- Nuevo perfil `COORDINADOR_ZONA` en `Perfil`.
- `InicializadorZonas` (arranque): si la tabla `zona` está vacía, crea las 18 zonas del CSV y asigna cada concejo por
  su INE. Después, en cada arranque, solo asigna concejos **sin zona** que estén en el CSV; nunca deshace lo editado.
  Se puede desactivar con `interventores.zonas.precargar=false`.

### Permisos
- El token del coordinador de zona lleva el mismo scope `coordinacion` que coordinación (así entra en
  `/coordinacion/**`) más la claim `perfil`. Las zonas **no** van en el token (son editables): se leen de la base de
  datos por usuario con una caché corta (5 s) que se invalida al editar zonas o usuarios.
- `AmbitoCoordinacion`: `todas` (coordinación central) o un conjunto de `concejoId` (unión de los concejos de sus
  zonas). Todos los servicios de coordinación filtran por él.
- Solo coordinación central: editar zonas, crear o editar usuarios `COORDINACION` y `COORDINADOR_ZONA`, ver usuarios
  de otras zonas.
- Coordinador de zona, dentro de su ámbito: panel, mesas, pendientes, ayuntamientos, edición/fijado de datos,
  constitución, incidencias (ver y gestionar), cobertura, documentos, y alta/edición/clave temporal de interventores
  y apoderados (solo mesas y concejos de su zona). Fuera de su ámbito: 403 con mensaje "Fuera de tu zona".
- Un dato fijado por un coordinador de zona bloquea igual que uno de coordinación central (`envio.coordinacion=true`).
- El panel de un coordinador de zona no incluye el hemiciclo ni el reparto autonómico (son de toda Asturias):
  `resultados` llega como `null` y el panel muestra en su lugar el resumen de su zona y los concejales de sus
  ayuntamientos.

### API de zonas
| Método | Ruta | Quién | Qué |
|---|---|---|---|
| GET | `/coordinacion/zonas` | ambos | `[{id, codigo, nombre, orden, concejos:[{id, ine, nombre}], coordinadores:[{id, usuario, nombre}], mesas}]` (zona: solo las suyas) |
| POST | `/coordinacion/zonas` | central | `{codigo, nombre}` → 201 |
| PUT | `/coordinacion/zonas/{id}` | central | `{nombre, orden}` |
| PUT | `/coordinacion/zonas/{id}/concejos` | central | `{concejos:[ids]}`: los mueve a esta zona (los quita de la anterior) |
| DELETE | `/coordinacion/zonas/{id}` | central | solo si no tiene concejos (si no, 409) |
| POST | `/coordinacion/zonas/restablecer` | central | vuelve a la asignación de las Juntas Electorales de Zona |

Usuarios: `perfil` admite `COORDINADOR_ZONA`; `PUT /coordinacion/usuarios/{id}/zonas` `{zonas:[ids]}`. La ficha de
usuario devuelve `zonas`. `POST /auth/login` devuelve también `perfil` y `zonas:[{id,nombre}]`.

## 2. Constitución de la mesa
Por la mañana (8:00-9:30) el interventor confirma si la mesa se ha constituido.

- Tabla `constitucion_mesa(id, uuid_cliente UNIQUE, mesa_id, interventor_id, constituida BOOLEAN, hora TIME NULL,
  observaciones VARCHAR(500) NULL, coordinacion BOOLEAN, creada_en_movil, recibida_en)`. Nunca se modifica ni borra:
  vale la última recibida para la mesa (como las versiones de los envíos).
- `POST /constitucion` (síncrono, sin Kafka: un dato por mesa y poco volumen):
  `{uuidCliente, mesa, constituida, hora:"HH:mm", observaciones, creadoEnMovil}`.
  201 guardada; 200 reintento con el mismo uuid y mismos datos; 409 uuid con otros datos o dato fijado por
  coordinación; 403/404 como en `/envios`; 400 si `constituida=true` sin `hora`.
- Edición de coordinación: igual que los envíos; si la vigente es de coordinación, el interventor recibe 409.
- `GET /mis-mesas`: cada mesa lleva `constitucion: {constituida, hora, observaciones, deCoordinacion}` o `null`.
- Panel: por mesa `constitucion` (`CONSTITUIDA`, `NO_CONSTITUIDA`, `SIN_DATO`) y totales por concejo, zona y
  Asturias. "Pendientes" añade el tipo `CONSTITUCION`.

## 3. Incidencias
- Tabla `incidencia(id, uuid_cliente UNIQUE, mesa_id, interventor_id, categoria, gravedad, descripcion
  VARCHAR(1000), estado, creada_en_movil, recibida_en, actualizada_en)`.
- Tabla `incidencia_historial(id, incidencia_id, estado, nota VARCHAR(500), usuario_id, en)`: una fila al crearla y
  otra por cada cambio de estado o nota (auditoría y versión del panel).
- Categorías: `APERTURA_RETRASADA`, `FALTA_MIEMBROS_MESA`, `FALTA_PAPELETAS_SOBRES`, `CABINA_ACCESIBILIDAD`,
  `PROPAGANDA_COACCION`, `ALTERCADO`, `INTERVENTOR_IMPEDIDO`, `CENSO_IDENTIFICACION`, `RECLAMACION_PROTESTA`, `OTRA`.
- Gravedad: `BAJA`, `MEDIA`, `ALTA`. Estado: `ABIERTA` → `EN_GESTION` → `RESUELTA` (se puede reabrir).
- `POST /incidencias` `{uuidCliente, mesa, categoria, gravedad, descripcion, creadoEnMovil}`: 201/200 (reintento)/409
  (uuid con otros datos)/403/404/422 (categoría o gravedad no válidas, descripción vacía o > 1000).
- `GET /mis-incidencias`: las del usuario, con `estado` y la última `nota` de coordinación (el interventor ve la
  respuesta).
- `GET /coordinacion/incidencias?estado=&gravedad=&zona=&concejo=&mesa=`: ordenadas por estado (abiertas primero),
  gravedad y fecha; filtradas por ámbito. Cada una con `mesa`, `concejo`, `zona`, `usuario`, `nombre`, `telefono`,
  `historial` y número de fotos.
- `PUT /coordinacion/incidencias/{id}` `{estado, nota}`.
- Panel: totales por estado y gravedad (Asturias, zona, concejo) y por mesa el número de incidencias abiertas.

## 4. Participación comparada con 2023
- Tabla `participacion_referencia(id, eleccion VARCHAR(60), concejo_id NULL, hora VARCHAR(5), censo INT, votantes INT)`;
  `hora` ∈ `14`, `18`, `FINAL`. `concejo_id` nulo = ámbito Asturias (en el CSV, `ine=33`). Carga al arrancar desde `prueba/participacion-2023.csv`
  (`ine;hora;censo;votantes`) si la tabla está vacía; la etiqueta sale de
  `interventores.referencia.eleccion` (por defecto "Autonómicas 2023").
- En 2023 los avances oficiales fueron a las **14 y 18 h**; para las 12 y 16 h no hay referencia oficial y el panel
  lo dice ("sin referencia").
- Cálculo justo: el porcentaje actual usa solo las mesas que han informado esa hora (votantes / censo de esas
  mesas); el de referencia usa los mismos concejos (suma de votantes 2023 / suma de censo 2023 de los concejos con al
  menos una mesa informada). Diferencia en puntos.
- Excepción para toda Asturias: del avance de 2023 a las 14 y 18 h solo hay el dato global (36,16 % y 50,66 %; no
  hay desglose por concejo, `prueba/participacion-2023.md`). Con la fila `ine=33` el bloque `asturias` del panel de
  coordinación central compara a esas horas con el **porcentaje global**, no con el cálculo «justo» por concejos
  informados (si algún concejo tuviera referencia propia a esa hora, se usa el cálculo justo). Circunscripción, zona,
  concejo y el bloque `asturias` del coordinador de zona siguen con `referencia: null` a las 14 y 18 h.
- `FINAL` se compara con los votantes del escrutinio autonómico.
- Panel: `comparativa: {eleccion, horas:[{hora, actual, referencia, diferencia, mesasInformadas}]}` en Asturias,
  circunscripción, zona y concejo.

## 5. Semáforo de cobertura
- `interventor.ultimo_acceso TIMESTAMP NULL` (V9), actualizado en cada login correcto.
- `interventores.jornada.inicio` (ISO 8601, opcional): si se configura, solo cuentan los accesos desde esa hora.
- Por mesa:
  - **Rojo**: sin interventor activo asignado y sin apoderado activo de su concejo.
  - **Ámbar**: solo la cubre un apoderado, o tiene interventor asignado que aún no ha entrado en la app.
  - **Verde**: interventor asignado que ya ha entrado, o mesa con la constitución confirmada.
- Panel: `cobertura: {verde, ambar, rojo}` en Asturias, zona y concejo; por mesa `cobertura` y `motivo`.
- `GET /coordinacion/cobertura?zona=&concejo=&estado=`: lista de mesas con estado, motivo, interventores (nombre y
  teléfono) y apoderados del concejo, para llamar.

## 6. Documentos
Se amplía el almacén de actas (`acta_foto`, `docs/actas.md`) a cualquier documento de la mesa:

- `tipo` admite además `CONSTITUCION` (acta de constitución), `INCIDENCIA` y `OTRO`. Columnas nuevas (V9):
  `incidencia_id BIGINT NULL` y `descripcion VARCHAR(200) NULL`.
- `POST /actas` (y su alias `POST /documentos`) con los campos de siempre más `incidencia` (uuid de la incidencia,
  obligatorio con `tipo=INCIDENCIA`, debe ser del mismo usuario y mesa) y `descripcion` (opcional, para `OTRO`).
  Límites: 6 fotos por (mesa, tipo, usuario); con `INCIDENCIA`, 6 por incidencia; con `OTRO`, 10.
- `GET /coordinacion/documentos?zona=&concejo=&mesa=&tipo=&usuario=&pagina=&tamano=` (por ámbito, más recientes
  primero, tamaño máximo 100): `{total, elementos:[{id, mesa, concejo, zona, tipo, usuario, nombre, perfil, bytes,
  contentType, descripcion, incidencia, recibidaEn}]}`. `GET /coordinacion/actas` se mantiene.
- `GET /coordinacion/actas/{id}/imagen` comprueba el ámbito (403 fuera de zona).
- El panel cuenta documentos por mesa y tipo (`actas` pasa a incluir los tipos nuevos).

## Versión del panel y SSE
La versión pasa a ser la suma de `max(id)` de `envio`, `acta_foto`, `constitucion_mesa` e `incidencia_historial`:
cualquier dato nuevo, foto, constitución o cambio de incidencia refresca el panel y el flujo SSE. El panel se sigue
calculando en segundo plano una vez por versión; el filtrado por zona se hace sobre ese cálculo (o con una caché por
versión y ámbito), nunca recalculando todo en cada petición.

## Panel (dashboard)
- Entrada: muestra el perfil y, si es de zona, el nombre de sus zonas en la cabecera.
- Pestaña **Jornada** (nueva, la primera por la mañana): constitución (constituidas/no/sin dato), semáforo de
  cobertura y participación frente a 2023, con tabla por zona (central) o por concejo (zona).
- Pestaña **Incidencias**: lista en directo con filtros, cambio de estado con nota y fotos adjuntas; aviso visible de
  las abiertas de gravedad alta.
- Pestaña **Documentos**: cuadrícula de miniaturas con filtros (zona, concejo, mesa, tipo, usuario) y visor.
- Pestaña **Zonas** (solo central): renombrar, crear, borrar vacías, mover concejos y restablecer las Juntas
  Electorales de Zona; coordinadores asignados.
- Cabecera y ficha de ayuntamiento: participación con la diferencia frente a 2023.
- Árbol de mesas: icono de constitución, punto de color de cobertura e incidencias abiertas.
- Usuarios: alta de coordinadores de zona (central) con selección de zonas; el coordinador de zona solo ve los de su
  zona.

## App móvil
- Mi mesa: tarjeta **Constitución** (¿constituida?, hora, observaciones, foto opcional del acta de constitución).
- Tarjeta **Incidencias**: nueva incidencia (categoría, gravedad, descripción, foto opcional) y lista de las mías con
  estado y respuesta de coordinación.
- **Otros documentos**: subir fotos con una descripción.
- Todo pasa por la cola local: sin cobertura se guarda y se reenvía (mismo `uuidCliente`).
- El apoderado tiene lo mismo en cada mesa de sus concejos.

## Desviaciones y decisiones de la implementación (servidor)
- `interventor.coordinacion` es `true` también para `COORDINADOR_ZONA`: un dato fijado por un coordinador de zona
  bloquea igual a interventores y apoderados.
- `/resultados` es solo para coordinación central (403 para zona).
- `incidenciasAbiertas` y `abiertas` cuentan las no `RESUELTA`. `incidencias` lleva `total`, `abiertas`,
  `abiertasAltas`, `porEstado`, `porGravedad` (todas) y `abiertasPorGravedad`.
- `comparativa.horas` incluye 12, 14, 16, 18 y `FINAL`; la referencia es `null` si no hay datos (en 2023 reales, solo
  `FINAL` por concejo y 14 y 18 h para el bloque `asturias` central).
- `GET /coordinacion/concejos` (y `ConcejoResumen`) lleva `id` y `zonaId` (null si no tiene zona) para que el panel pueda
  mover a una zona también concejos sin zona.
- Zona: `reparto: null`, `asturias` sin `escanos`, `perfil` en el panel y `resultados: null`.
- `PUT /coordinacion/zonas/{id}/concejos` mueve los concejos indicados a esa zona (no reemplaza la lista).
- `POST /coordinacion/zonas/restablecer` reasigna los concejos a las Juntas Electorales de Zona oficiales y conserva
  las zonas personalizadas.
- Usuarios sin ubicación: un coordinador de zona solo los alcanza por id y puede colocarlos en su ámbito.
- Foto de tipo `INCIDENCIA` con incidencia inexistente: 404.
- `mesas-pendientes?tipo=` es texto y acepta `CONSTITUCION`.
- El recálculo del panel también se dispara por login (`ultimo_acceso`) y por ediciones de zonas/usuarios, sin cambiar
  la `version` anunciada.
- Datos de prueba: `z01`..`z18` (coordinadores de zona, clave de prueba) y el 2 % de las mesas sin interventor (el
  usuario `iNNNN` existe sin mesa). No aparece ROJO porque cada concejo tiene apoderado (quedan en ÁMBAR). La
  simulación completa envía ~2 % menos que los 8.658 envíos de `docs/rendimiento.md`.
- Demo: `zona-oviedo`/`clave-zona` (JEZ-10). El INE demo 33076 es Villaviciosa en el catálogo oficial (JEZ-17).
