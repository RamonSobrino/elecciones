# Participación 2023 por concejo (autonómicas, 28-05-2023)

Fichero: `participacion-2023.csv` (`ine;hora;censo;votantes`).

## Fuente
- SADEI, tabla PxWeb «Censo y participación en las elecciones a la Junta General del Principado de Asturias» (Juntas electorales del Principado, elaborado por SADEI): https://www.sadei.es/sadei/resultados-electorales/elecciones-autonomicas_249_1_ap.html?f=19__04$$190402.px
- Variables: «Censo electoral» y «Votos emitidos», convocatoria 28 de mayo de 2023, sin «Residentes ausentes» (CERA).
- Consulta: 2026-12-09 (la tabla consta como actualizada el 26-11-2026).
- Extracción hecha con el agente de Firecrawl sobre la tabla (el acceso directo a sadei.es desde el contenedor estaba bloqueado).

## Cobertura por hora
- `FINAL`: los 78 concejos, con datos reales. Censo = CER 2023 de cada concejo.
- `14` y `18` por concejo: sin filas. No se ha encontrado avance por concejo de las 14:00 y 18:00 (autonómicas ni municipales). `resultadosasturias2023.infoelecciones.com` ya no resuelve por DNS, infoelectoral está tras Cloudflare y SADEI solo publica el cierre.
- `14` y `18` de toda Asturias: dos filas con `ine=33` (ámbito Asturias, no es el INE de ningún concejo; en la base van con `concejo_id` nulo). Con el avance oficial de abajo: `censo` = round(votantes / porcentaje) y `votantes` los de la prensa:
  - 14:00: 302.124 votantes, 36,16 % → censo 835.520.
  - 18:00: 422.762 votantes, 50,66 % → censo 834.508.
  Los dos censos derivados difieren porque los porcentajes de prensa vienen redondeados a dos decimales; el que importa es el cociente (36,16 % y 50,66 %).
- Uso en el servidor: solo en la comparativa del bloque `asturias` del panel de coordinación central. Para el resto de ámbitos (circunscripción, zona, concejo, y el bloque `asturias` de un coordinador de zona) la referencia a las 14 y 18 h sigue siendo `null`. Para el bloque `asturias` la comparación es con el porcentaje global de Asturias: no hay desglose por concejo para hacer el cálculo «justo» (mismas mesas informadas), así que mientras solo han informado unas pocas mesas la diferencia puede ser engañosa.

## Totales de Asturias (avances oficiales, prensa)
Fuente: La Nueva España, 28-05-2023 (https://www.lne.es/asturias/canal-parlamento/2023/05/28/participacion-sigue-subiendo-supera-cincuenta-88008760.html)
- 14:00: 36,16 % del censo (302.124 votantes).
- 18:00: 50,66 % del censo (422.762 votantes).

## Limitaciones
- El censo de este fichero (CER 2023) difiere algo del de `concejos-asturias.csv` (otra fecha de cierre).
- La participación final de residentes es 64,36 %, no 55-57 %.
- Los porcentajes de avance de Asturias se calculan sobre el censo que usa el Ministerio, que puede incluir CERA; no son exactamente comparables con este censo.
