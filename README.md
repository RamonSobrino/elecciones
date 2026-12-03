# Interventores Asturias

Aplicación para que los interventores del partido envíen en caliente los datos de su mesa
el día de las elecciones autonómicas de Asturias, y la coordinación los vea en directo.

| Carpeta | Qué es | Tecnología |
| --- | --- | --- |
| `servidor/` | API central: recibe los envíos, valida y evita duplicados | Spring Boot 4 + PostgreSQL |
| `movil/` | App del interventor, funciona sin cobertura | Angular + Capacitor (Android e iPhone) |
| `dashboard/` | Panel de coordinación en directo (hemiciclo, tarjetas por circunscripción, mesas y pendientes) | Angular |

Documento de estructura: ver `docs/estructura.md`.

Entorno de prueba general con datos de Asturias (Docker Compose, web, API y APK): ver `despliegue/prueba/README.md`.
