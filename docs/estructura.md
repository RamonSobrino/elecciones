# Estructura del sistema

Documento completo y editable: https://claude.ai/artifact/A3tQVd8P3Xe5cSimLindPY

- **App móvil (Angular + Capacitor):** cada interventor entra, ve su mesa y envía participación (14:00 y 18:00) y escrutinio. Todo se guarda primero en el móvil y se reenvía solo cuando hay cobertura. Cada envío lleva un UUID generado en el móvil.
- **Servidor central (Spring Boot + PostgreSQL):** comprueba que la mesa es del interventor, votantes ≤ censo y candidaturas + blancos + nulos = votantes. Un UUID repetido no se guarda dos veces; una corrección es una versión nueva.
- **Dashboard (Angular):** participación y resultados en directo por Asturias, circunscripción, concejo y mesa, reparto D'Hondt de los 45 escaños con barrera del 3 %, mesas sin datos y avisos.
- **Tamaño:** ~1.450 mesas, hasta ~3.000 interventores; pico entre las 20:00 y las 22:00.
- **Canal de envío:** la app envía a través de una interfaz de "canal" para poder cambiar HTTP directo por una cola asíncrona (p. ej. Kafka detrás de una pasarela) sin tocar las pantallas. Se está estudiando aparte.
