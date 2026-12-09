# Contenido comercial (fuente del dossier y de la presentación)

Texto base del que salen `dossier-comercial.docx`/`.pdf` y `presentacion.pptx`. Si cambia el producto, se cambia aquí
y se regeneran con los scripts de `generador/`.

Reglas: solo cifras medidas o documentadas en el repo; sin clientes inventados; sin datos económicos ni de infraestructura ni proveedores (condiciones "a consultar"); sin nombres de competidores; sin logos de partidos.
Las capturas son de una **simulación** (votos aleatorios, siglas de ejemplo) y así se indica al pie.

## Identidad

- Producto: **Interventores Asturias**. Lema: *"Los datos de cada mesa, en directo y sin errores, la misma noche electoral."*
- Paleta neutra (no asociada a ningún partido): azul noche `14213D`, azul acero `1F4E79`, verde azulado `0F766E`
  (acento principal), ámbar `D97706` (acento para cifras), gris claro `F3F5F8`, texto `1F2937`, gris medio `6B7280`.
- Tipografía: Calibri (títulos en negrita), cuerpo 11 pt en el dossier.

## 1. El problema

La noche electoral, los datos de las mesas llegan a la sede por llamadas, mensajes y hojas que alguien vuelve a
teclear. Eso supone:
- **Retraso**: la coordinación ve los resultados tarde y por partes.
- **Errores**: cifras mal copiadas, sumas que no cuadran, mesas contadas dos veces.
- **Puntos ciegos**: no se sabe qué mesas faltan, cuáles no se han constituido ni a quién llamar.
- **Picos imposibles**: entre las 20 y las 22 h llegan a la vez los escrutinios de todas las mesas.

## 2. La solución

Una app móvil para interventores y apoderados, un servidor central que valida cada dato y un panel de coordinación
que se actualiza solo, con coordinadores por zona para repartir el seguimiento.

Tres piezas:
1. **App del interventor** (Android; iPhone desde el navegador): confirma la constitución de la mesa, avisa de
   incidencias y envía la participación y los escrutinios, con foto del acta. Funciona sin cobertura.
2. **Servidor central**: comprueba cada envío, evita duplicados y guarda el historial de correcciones.
3. **Panel de coordinación** (web): resultados en directo, reparto de escaños y concejales, seguimiento de la jornada
   (constitución, incidencias, cobertura, participación y documentos), mesas pendientes y gestión de usuarios.

## 3. Por qué elegir Interventores Asturias

Para un partido o agrupación que quiere sus datos la misma noche. Ocho razones.

1. **Especialista en la noche electoral.** No es un CRM genérico de campaña. Está hecho para una sola cosa: que cada
   mesa informe y coordinación lo vea al momento.
2. **Datos validados en origen.** Los votantes no superan el censo. Las sumas cuadran antes de enviar. No hay
   duplicados. Cada corrección queda en el historial y coordinación puede fijar el dato.
3. **Escaños en directo.** D'Hondt autonómico por circunscripción con barrera del 3 % y concejales por ayuntamiento
   con la del 5 %. Sin esperar a nadie.
4. **Dos escrutinios por mesa.** Autonómico y municipal, en elecciones concurrentes. Cada concejo con sus propias
   candidaturas.
5. **Funciona sin cobertura.** El envío se guarda en el móvil y se reenvía solo al recuperar señal.
6. **Probado a escala real.** Simulación con las 1.443 mesas oficiales y 1.443 interventores: 13.033 peticiones en 72 s
   sin errores.
7. **Protección de datos sólida (RGPD).** Datos personales mínimos. Acceso por perfil y por zona. Contraseñas
   cifradas. Claves temporales sin email ni SMS. Las fotos de actas no salen a servicios de terceros ni a IA externa.
   Historial auditable. Usuarios desactivables al momento.
8. **Organización territorial real.** Las 18 zonas de las Juntas Electorales de Zona de Asturias y un coordinador por
   zona, que ve solo lo suyo.

## 4. Cómo funciona la jornada

| Momento | Qué envía el interventor | Qué ve coordinación |
|---|---|---|
| 8:00-9:30 | Confirma si la mesa se ha constituido (hora, observaciones y foto del acta de constitución) | Mesas constituidas, no constituidas y sin dato, por zona, concejo y mesa |
| 12:00, 14:00, 16:00, 18:00 | Votantes de su mesa (participación, común a autonómicas y municipales) | Participación por hora en Asturias, circunscripción, concejo y mesa, comparada con 2023; mesas que aún no han informado |
| Tras el cierre (pico 20-22 h) | Escrutinio autonómico y escrutinio municipal: votos de cada candidatura, blancos y nulos, con foto del acta | Hemiciclo y D'Hondt por circunscripción, concejales por ayuntamiento, pendientes |
| En cualquier momento | Incidencias (categoría, gravedad, descripción y fotos) y correcciones (quedan como nueva versión) | Incidencias en directo con su estado; el último dato válido; coordinación puede fijar un dato |

## 5. Seguimiento de la jornada

Además de los resultados, coordinación sigue cómo va la jornada mesa a mesa.

- **Coordinadores por zona.** 18 zonas predefinidas según las Juntas Electorales de Zona de Asturias, editables desde
  el panel (renombrar, crear, mover concejos, restablecer). Cada coordinador de zona ve y gestiona solo sus mesas,
  usuarios, incidencias y documentos; fuera de su zona no accede a nada. Los datos que fija valen igual que los de
  coordinación central.
- **Confirmación de mesa constituida.** Por la mañana, el interventor confirma desde el móvil si la mesa se ha
  constituido y a qué hora. Coordinación ve cuántas faltan.
- **Incidencias en directo.** El interventor avisa desde el móvil (categoría, gravedad, descripción y fotos).
  Coordinación las ve al momento, las pasa de abierta a en gestión y a resuelta, y responde con una nota que el
  interventor lee en su móvil. Cada cambio queda en el historial.
- **Participación comparada con 2023.** Cada hora se compara con las Autonómicas 2023 a la misma hora: las 14 y 18 h
  frente al avance oficial de toda Asturias, y el cierre por concejo. Si no hay referencia oficial, el panel lo dice.
- **Semáforo de cobertura.** Marca las mesas sin interventor ni apoderado, las cubiertas solo por un apoderado y
  las que tienen interventor que aún no ha entrado en la app, con nombre y teléfono para llamar.
- **Documentos.** Actas de escrutinio, actas de constitución, fotos de incidencias y otros papeles de la mesa, en una
  cuadrícula con filtros y visor. Los ven la coordinación central y la de zona (cada una, lo suyo).

## 6. App del interventor y del apoderado

- Entra con usuario y contraseña; ve **su mesa** (el apoderado, todas las de sus concejos).
- **Constitución de la mesa**: confirma si se ha constituido, la hora y observaciones, con foto opcional del acta.
- **Incidencias**: avisa a coordinación y consulta el estado y la respuesta.
- **Otros documentos**: sube fotos de cualquier otro papel de la mesa, con una descripción.
- Formularios de participación (12, 14, 16 y 18 h) y de los **dos escrutinios** (autonómico y municipal, con las
  candidaturas propias de cada concejo).
- **Foto del acta original** en cada escrutinio, enviada al servidor central junto con los datos.
- **Sin cobertura no se pierde nada**: cada envío se guarda primero en el móvil y se reenvía solo al recuperar señal.
- Cada envío lleva un identificador único: aunque se reenvíe varias veces, se guarda una sola.
- El interventor ve el estado de cada envío: aceptado, guardado o rechazado (con el motivo).
- Comprueba los datos antes de enviar: votantes no superan el censo; candidaturas + blancos + nulos = votantes.
- APK para Android; en iPhone funciona desde el navegador, sin pasar por la App Store.

## 7. Panel de coordinación

- **En directo**: se actualiza solo, sin recargar la página.
- **Jornada**: constitución de mesas, semáforo de cobertura, incidencias y participación frente a 2023.
- Cabecera con el porcentaje escrutado (autonómico y municipal) y la participación a cada hora.
- **Hemiciclo de 45 escaños** y reparto D'Hondt por circunscripción (Central 34, Occidental 6, Oriental 5) con la
  barrera legal del 3 %; indica el último escaño y qué candidatura lo disputa y por cuántos votos.
- **Ayuntamientos**: ficha de cada uno de los 78 concejos con el escrutinio municipal real y el reparto de concejales
  (barrera del 5 %), más el voto autonómico del concejo.
- **Mesas**: árbol circunscripción > concejo > mesa, con local, dirección, constitución, cobertura, incidencias
  abiertas, participación por hora y los dos escrutinios.
- **Pendientes**: qué mesas faltan por cada tipo de dato (incluida la constitución) y en qué concejos, para llamar a
  quien corresponda.
- **Incidencias** y **Documentos**: lista en directo con filtros y cuadrícula con visor.
- **Zonas**: las 18 Juntas Electorales de Zona con sus concejos y coordinadores (coordinación central).
- **Edición por coordinación**: corrige un dato y lo deja fijado; el interventor ya no puede sobrescribirlo.
- **Gestión de usuarios**: alta de interventores, apoderados y coordinadores de zona, asignación de mesa, concejos o
  zonas, claves temporales que el usuario debe cambiar al entrar.
- El coordinador de zona ve el resumen y los concejales de su zona; el hemiciclo es de toda Asturias.
- También se consulta desde el móvil.

## 8. Así se ve

Capturas de una simulación (datos aleatorios, usuarios y teléfonos de prueba).

- `movil-pantallas.jpg` (3 pantallas, proporción 1600x1230): Mi mesa con las participaciones y escrutinios por enviar;
  constitución de la mesa con foto del acta; incidencias con la respuesta de coordinación y otros documentos.
- `movil-constitucion.jpg`: el interventor confirma que la mesa se constituyó a las 09:28 y adjunta la foto del acta.
- `movil-incidencia.jpg`: formulario de nueva incidencia en el móvil (categoría, gravedad, descripción y foto).
- `jornada.jpg`: pestaña Jornada con constitución, cobertura, incidencias y participación frente a 2023.
- `incidencias.jpg`: lista de incidencias en directo con filtros, gravedad, estado y fotos.
- `documentos.jpg`: cuadrícula de documentos de todas las mesas con filtros por zona, concejo, mesa y tipo.
- `zonas.jpg`: las 18 Juntas Electorales de Zona con sus concejos y coordinador.
- `panel-resultados.jpg`, `ayuntamiento-oviedo.jpg`, `mesas-oviedo.jpg`, `pendientes.jpg` y `movil-panel.jpg`: resultados,
  ficha de ayuntamiento, mesas, pendientes y panel en el móvil.

## 9. Fiabilidad: diseñado para la noche electoral

- **Cola de mensajes (Kafka)** entre la recepción y la base de datos: el servidor responde al instante y absorbe el pico
  de 20 a 22 h sin bloquear a nadie.
- **Orden garantizado por mesa**: los datos de una misma mesa se procesan en el orden en que llegaron.
- **Sin duplicados** (identificador único por envío) y **sin pérdidas** (reintentos automáticos y cola de rechazados
  para revisar).
- **Historial completo**: una corrección nunca borra el dato anterior; se guarda como versión nueva.
- **Escala horizontal**: más instancias del servidor reparten la carga (hasta 6 consumidores con la configuración
  actual, ampliable antes de la jornada).

## 10. Probado a escala real

- **1.443 mesas** y sus locales y direcciones oficiales (BOPA núm. 197, 12-10-2026), **78 concejos** y **3
  circunscripciones**.
- Simulación de la **jornada completa**: **1.443 interventores** y **13.033 peticiones** (constitución, documentos,
  incidencias, cuatro participaciones y dos escrutinios) en **72 segundos**, **sin errores**. Con PostgreSQL, en un
  equipo de 16 núcleos donde comparten máquina el simulador, Kafka y la base de datos.
- Con coordinación atendiendo las incidencias durante la simulación: 60 incidencias, 30 fotos de incidencia, 128 de
  constitución y 24 de otros documentos.
- Medida anterior, solo con participación y escrutinios (**8.658 envíos**): 72 segundos hasta tener las 1.443 mesas
  escrutadas en el panel, con PostgreSQL y tres paneles abiertos, en un equipo de 4 núcleos (59 s con base de datos
  en memoria).
- El panel responde con una mediana de **46 ms** durante la simulación en el servidor de prueba.

## 11. Seguridad y protección de datos

- Cuatro perfiles: **interventor** (como mucho una mesa), **apoderado** (los concejos que tenga asignados),
  **coordinador de zona** (las zonas que tenga asignadas) y **coordinación central**.
- Cada envío se autoriza en el servidor: nadie puede enviar datos de una mesa que no le corresponde, y un coordinador
  de zona no accede a nada fuera de su zona.
- **Datos personales mínimos** y acceso por perfil y por zona.
- Contraseñas cifradas (BCrypt); claves temporales que solo se muestran a coordinación, sin email ni SMS, y cambio
  obligatorio al entrar.
- Las fotos de actas y documentos se guardan en el servidor propio: no salen a servicios de terceros ni a IA externa.
- Historial auditable: nada se borra ni se sobrescribe.
- Usuarios desactivables al momento.
- Acceso por HTTPS o por red local; ninguna clave en el código.

## 12. Tecnología

| Capa | Tecnología |
|---|---|
| App móvil | Angular 22 + Capacitor 8 (Android; web para iPhone), almacenamiento local IndexedDB |
| Servidor | Java 21, Spring Boot 4, Flyway |
| Mensajería | Apache Kafka (6 particiones por código de mesa, reintentos y cola de rechazados) |
| Base de datos | PostgreSQL |
| Panel | Angular 22, actualización en directo (SSE) |
| Despliegue | Docker Compose (contenedores estándar) |

Tecnologías abiertas y estándar, sin dependencia de un proveedor concreto.

## 13. Implantación

1. **Carga de datos**: mesas, locales y censo desde el fichero oficial; candidaturas autonómicas y municipales; zonas.
2. **Usuarios**: alta de interventores, apoderados y coordinadores de zona desde el panel y asignación de mesas.
3. **Ensayo general**: simulación completa de la jornada y formación de interventores.
4. **Jornada electoral**: seguimiento en directo y soporte técnico.
5. **Cierre**: conservación de los datos, las actas, los documentos y el historial de envíos.

## 14. Modalidades (a concretar)

- Licencia de uso por proceso electoral.
- Puesta en marcha y configuración para cada proceso.
- Soporte durante el ensayo y la jornada electoral.
- Adaptación a otros procesos (los datos de mesas y candidaturas se cargan desde ficheros).

Condiciones: a consultar. Contacto: Ramon Sobrino Llorca · ramonsobrinollorca@gmail.com · 676 533 630.
