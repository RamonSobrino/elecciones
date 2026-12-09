# Capturas del dashboard con la simulación completa

Registro de cómo queda el panel de coordinación con todos los datos de una noche electoral simulada
(3-12-2026): `despliegue/prueba/simular.py --interventores 1443 --fase todo`, es decir, las 1.443 mesas con
participación a las 12, 14, 16 y 18 h y los dos escrutinios (autonómico y municipal).

El simulador es determinista (cada interventor usa su propia semilla), así que estas capturas se tomaron
repitiendo la misma simulación en local, y se comprobó que los totales coinciden con los del servidor de prueba:
485.756 votantes, 4.573 blancos y 2.728 nulos; escaños PSOE 8, PP 8, FORO 8, IU-CXA 7, PODEMOS 7 y VOX 7.
Los votos del simulador son aleatorios y parecidos entre candidaturas, por eso el reparto sale tan igualado.

| Fichero | Qué muestra |
|---|---|
| `01-resultados.jpg` | Cabecera (escrutado y participación por hora), hemiciclo y tarjetas por circunscripción |
| `02-mesas-arbol.jpg` | Pestaña Mesas: árbol circunscripción > concejo |
| `03-mesas-oviedo.jpg` | Mesas de Oviedo con local, participación por hora y los dos escrutinios (primeras filas) |
| `04-ayuntamiento-oviedo.jpg` | Ficha de Oviedo con el reparto de concejales y la tabla de los 78 concejos |
| `05-ayuntamiento-gijon.jpg` | Ficha de Gijón |
| `06-ayuntamiento-gijon-autonomico.jpg` | Gijón con el voto autonómico del concejo desplegado |
| `07-resumen-78-concejos.jpg` | Tabla resumen de los 78 concejos |
| `08` a `13-pendientes-*.jpg` | Pendientes por tipo (participación 12/14/16/18 h, escrutinio autonómico y municipal): ninguna |
| `14-movil-resultados.jpg` | Resultados en el móvil (390 px) |
| `15-movil-ayuntamiento-oviedo.jpg` | Ficha de Oviedo en el móvil |

## Jornada, incidencias, documentos y zonas (2026-12-09)

Capturas de las ampliaciones de coordinadores por zona, constitución de mesa, incidencias, comparativa con 2023,
semáforo de cobertura y documentos (`docs/zonas-y-jornada.md`). Se tomaron con Playwright (Chromium, 1440x900 a doble
densidad en el panel y Pixel 7 en el móvil) contra la aplicación completa levantada en un contenedor (PostgreSQL 16,
Kafka 4.1 y servidor Spring Boot). Las de "a media jornada" (16 a 31) se hicieron tras las fases de
constitución, documentos, participación de las 12 h, incidencias y participación de las 14 h; las de resultados, al
terminar la simulación completa. Los usuarios, mesas, locales y teléfonos son de prueba; las fotos de actas e incidencias
de las capturas son imágenes sintéticas.

| Fichero | Qué muestra |
|---|---|
| `16-jornada-constitucion-semaforo.jpg` | Jornada (coordinación central) a media jornada: constitución de mesas, cobertura, incidencias y participación frente a 2023 |
| `17-incidencias-lista.jpg` | Incidencias: aviso de abiertas de gravedad alta sin gestionar, filtros y lista con fotos |
| `18-incidencia-historial-foto.jpg` | Una incidencia abierta con el cambio de estado, el historial de coordinación y las fotos adjuntas |
| `19-documentos-cuadricula.jpg` | Documentos: cuadrícula con actas de constitución, otros documentos y fotos de incidencias (253 documentos) |
| `20-documentos-visor.jpg` | Visor de un documento con anterior y siguiente |
| `21-zonas-juntas-electorales.jpg` | Zonas: las 18 Juntas Electorales de Zona con sus concejos y coordinador |
| `22-usuarios-coordinador-zona.jpg` | Usuarios filtrados por perfil "Coordinadores de zona" |
| `23-movil-login.jpg` | Móvil: pantalla de entrada |
| `24-movil-mi-mesa.jpg` | Móvil: Mi mesa con participación enviada (v2) y lo que toca ahora |
| `25-movil-constitucion.jpg` | Móvil: tarjeta de constitución de la mesa (hora, estado y foto del acta) |
| `26-movil-mis-incidencias-respuesta.jpg` | Móvil: mis incidencias con la respuesta de coordinación |
| `27-movil-nueva-incidencia.jpg` | Móvil: formulario de nueva incidencia (categoría, gravedad, descripción y foto) |
| `28-movil-otros-documentos.jpg` | Móvil: otros documentos con una foto subida |
| `29-movil-escrutinio-formulario.jpg` | Móvil: formulario del escrutinio autonómico con la suma que cuadra |
| `30-movil-apoderado-concejos.jpg` | Móvil: vista de apoderado, lista de sus concejos |
| `31-movil-apoderado-mesas.jpg` | Móvil: apoderado de Oviedo con las 281 mesas del concejo y buscador |
| `32-jornada-coordinador-zona-oviedo.jpg` | Coordinador de zona (`z10`, Oviedo): Jornada de su zona, final de la simulación |
| `33-resultados-coordinador-zona-oviedo.jpg` | Coordinador de zona: Resultados con el resumen de su zona y los concejales, sin hemiciclo |
| `34-resultados-final-hemiciclo.jpg` | Coordinación central: Resultados al final con el hemiciclo de 45 escaños |
| `35-jornada-participacion-vs-2023-final.jpg` | Jornada al final: participación a las 12, 14, 16 y 18 h y final frente a 2023 |
| `36-jornada-por-zona.jpg` | Tabla "Jornada por zona" con las 18 zonas (constituidas, cobertura, incidencias y diferencia con 2023) |

Totales de la simulación completa de este día (con los rangos de participación nuevos del simulador): 529.766 votantes,
5.063 blancos y 2.988 nulos; escaños PSOE 8, PP 8, VOX 8, IU-CXA 7, FORO 7 y PODEMOS 7. Participación final del 64,7 %
frente al 64,4 % de 2023.
