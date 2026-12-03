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
