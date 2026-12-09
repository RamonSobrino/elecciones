# Contenido comercial (fuente del dossier y de la presentación)

Texto base del que salen `dossier-comercial.docx`/`.pdf` y `presentacion.pptx`. Si cambia el producto, se cambia aquí
y se regeneran con los scripts de `generador/`.

Reglas: solo cifras medidas o documentadas en el repo; sin clientes ni precios inventados; sin logos de partidos.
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
- **Puntos ciegos**: no se sabe qué mesas faltan ni a quién llamar.
- **Picos imposibles**: entre las 20 y las 22 h llegan a la vez los escrutinios de todas las mesas.

## 2. La solución

Una app móvil para interventores y apoderados, un servidor central que valida cada dato y un panel de coordinación
que se actualiza solo.

Tres piezas:
1. **App del interventor** (Android; iPhone desde el navegador): envía la participación y los escrutinios de su mesa,
   con foto del acta. Funciona sin cobertura.
2. **Servidor central**: comprueba cada envío, evita duplicados y guarda el historial de correcciones.
3. **Panel de coordinación** (web): resultados en directo, reparto de escaños y concejales, mesas pendientes y gestión
   de usuarios.

## 3. Cómo funciona la jornada

| Momento | Qué envía el interventor | Qué ve coordinación |
|---|---|---|
| 12:00, 14:00, 16:00, 18:00 | Votantes de su mesa (participación, común a autonómicas y municipales) | Participación por hora en Asturias, circunscripción, concejo y mesa; mesas que aún no han informado |
| Tras el cierre (pico 20-22 h) | Escrutinio autonómico y escrutinio municipal: votos de cada candidatura, blancos y nulos, con foto del acta | Hemiciclo y D'Hondt por circunscripción, concejales por ayuntamiento, pendientes |
| Cualquier momento | Correcciones (quedan como nueva versión) | El último dato válido; coordinación puede fijar un dato |

## 4. App del interventor y del apoderado

- Entra con usuario y contraseña; ve **su mesa** (el apoderado, todas las de sus concejos).
- Formularios de participación (12, 14, 16 y 18 h) y de los **dos escrutinios** (autonómico y municipal, con las
  candidaturas propias de cada concejo).
- **Foto del acta original** en cada escrutinio, enviada al servidor central junto con los datos.
- **Sin cobertura no se pierde nada**: cada envío se guarda primero en el móvil y se reenvía solo al recuperar señal.
- Cada envío lleva un identificador único: aunque se reenvíe varias veces, se guarda una sola.
- El interventor ve el estado de cada envío: aceptado, guardado o rechazado (con el motivo).
- Comprueba los datos antes de enviar: votantes no superan el censo; candidaturas + blancos + nulos = votantes.
- APK para Android; en iPhone funciona desde el navegador, sin pasar por la App Store.

## 5. Panel de coordinación

- **En directo**: se actualiza solo, sin recargar la página.
- Cabecera con el porcentaje escrutado (autonómico y municipal) y la participación a cada hora.
- **Hemiciclo de 45 escaños** y reparto D'Hondt por circunscripción (Central 34, Occidental 6, Oriental 5) con la
  barrera legal del 3 %; indica el último escaño y qué candidatura lo disputa y por cuántos votos.
- **Ayuntamientos**: ficha de cada uno de los 78 concejos con el escrutinio municipal real y el reparto de concejales
  (barrera del 5 %), más el voto autonómico del concejo.
- **Mesas**: árbol circunscripción > concejo > mesa, con local, dirección, participación por hora y los dos escrutinios.
- **Pendientes**: qué mesas faltan por cada tipo de dato y en qué concejos, para llamar a quien corresponda.
- **Edición por coordinación**: corrige un dato y lo deja fijado; el interventor ya no puede sobrescribirlo.
- **Gestión de usuarios**: alta de interventores y apoderados, asignación de mesa o concejos, claves temporales que
  el usuario debe cambiar al entrar.
- También se consulta desde el móvil.

## 6. Fiabilidad: diseñado para la noche electoral

- **Cola de mensajes (Kafka)** entre la recepción y la base de datos: el servidor responde al instante y absorbe el pico
  de 20 a 22 h sin bloquear a nadie.
- **Orden garantizado por mesa**: los datos de una misma mesa se procesan en el orden en que llegaron.
- **Sin duplicados** (identificador único por envío) y **sin pérdidas** (reintentos automáticos y cola de rechazados
  para revisar).
- **Historial completo**: una corrección nunca borra el dato anterior; se guarda como versión nueva.
- **Escala horizontal**: más instancias del servidor reparten la carga (hasta 6 consumidores con la configuración
  actual, ampliable antes de la jornada).

## 7. Probado a escala real

- **1.443 mesas** y sus locales y direcciones oficiales (BOPA núm. 197, 12-10-2026), **78 concejos** y **3
  circunscripciones**.
- Simulación de la jornada completa: **1.443 interventores** enviando **8.658 envíos** (cuatro participaciones y dos
  escrutinios por mesa).
- Resultado medido: **72 segundos** desde el primer envío hasta tener las 1.443 mesas escrutadas en el panel, con
  PostgreSQL y tres paneles abiertos, en un equipo de 4 núcleos (59 s con base de datos en memoria).
- El panel responde con una mediana de **46 ms** durante la simulación en el servidor de prueba.

## 8. Seguridad y control de acceso

- Tres perfiles: **interventor** (como mucho una mesa), **apoderado** (los concejos que tenga asignados) y
  **coordinación**.
- Cada envío se autoriza en el servidor: nadie puede enviar datos de una mesa que no le corresponde.
- Contraseñas cifradas (BCrypt); claves temporales que solo se muestran a coordinación y cambio obligatorio al entrar.
- Usuarios desactivables al momento.
- Acceso por HTTPS (túnel) o por red local; ninguna clave en el código.

## 9. Tecnología

| Capa | Tecnología |
|---|---|
| App móvil | Angular 22 + Capacitor 8 (Android; web para iPhone), almacenamiento local IndexedDB |
| Servidor | Java 21, Spring Boot 4, Flyway |
| Mensajería | Apache Kafka (6 particiones por código de mesa, reintentos y cola de rechazados) |
| Base de datos | PostgreSQL |
| Panel | Angular 22, actualización en directo (SSE) |
| Despliegue | Docker Compose; en servidor propio o en la nube |

Tecnologías abiertas y estándar, sin dependencia de un proveedor concreto.

## 10. Implantación

1. **Carga de datos**: mesas, locales y censo desde el fichero oficial; candidaturas autonómicas y municipales.
2. **Usuarios**: alta de interventores y apoderados desde el panel y asignación de mesas.
3. **Ensayo general**: simulación completa de la jornada y formación de interventores.
4. **Jornada electoral**: seguimiento en directo y soporte técnico.
5. **Cierre**: conservación de los datos, las actas y el historial de envíos.

## 11. Modalidades (a concretar)

- Licencia de uso por proceso electoral.
- Instalación en la infraestructura del cliente o servicio gestionado.
- Soporte durante el ensayo y la jornada electoral.
- Adaptación a otros procesos (los datos de mesas y candidaturas se cargan desde ficheros).

Condiciones y precios: a consultar. Contacto: Ramon Sobrino Llorca · ramonsobrinollorca@gmail.com · 676 533 630.
