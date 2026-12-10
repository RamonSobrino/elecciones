# Usuarios, perfiles y apoderados

## Perfiles

| Perfil | Qué puede enviar | Cómo se le asigna |
|---|---|---|
| `INTERVENTOR` | Datos de **su mesa** (como mucho una; 0 = sin asignar) | Tabla `asignacion` (usuario ↔ mesa), única por usuario |
| `APODERADO` | Datos de **todas** las mesas de sus concejos | Tabla `apoderado_concejo` (usuario ↔ concejo) |
| `COORDINACION` | Cualquier mesa; ve el panel y gestiona usuarios | No se crea ni modifica por la API |
| `COORDINADOR_ZONA` | Cualquier mesa **de sus zonas**; ve el panel de su zona y gestiona interventores y apoderados de ella | Tabla `coordinador_zona` (usuario ↔ zona, una o varias); lo crea y lo asigna solo coordinación central |

**Un interventor tiene como mucho una mesa.** Coordinación puede cambiarla por otra, nunca darle varias (una mesa sí
puede tener varios interventores). Migración `V7__interventor_una_mesa.sql`: conserva la de menor `mesa_id` si había
duplicados y crea el índice único `ux_asignacion_interventor` sobre `asignacion(interventor_id)`.

**Coordinador de zona.** Entra en `/coordinacion/**` con el mismo scope que coordinación y la claim `perfil` en el token. Sus
zonas (Juntas Electorales de Zona o las que defina coordinación central) **no** van en el token: se leen de la base de datos
con una caché de 5 s que se invalida al editar zonas o usuarios. Fuera de su ámbito recibe `403 {"errores":["Fuera de tu zona"]}`.
Puede, dentro de su ámbito: ver el panel y los documentos, ver y gestionar incidencias, ver la cobertura, enviar y fijar datos
(un dato suyo bloquea igual que uno de coordinación central: la columna `interventor.coordinacion` es verdadera para ambos
perfiles) y dar de alta, modificar, reasignar y reenviar la clave de **interventores y apoderados** cuyas mesas o concejos sean
todos de su zona (un usuario recién creado, sin mesa ni concejo, lo puede colocar él). No puede: ver ni tocar usuarios de otras
zonas, ni coordinadores, ni editar zonas, ni consultar `GET /resultados` ni el hemiciclo (el panel le llega con `resultados: null`).
Migración `V9__zonas_y_jornada.sql`: `zona`, `concejo.zona_id`, `coordinador_zona` e `interventor.ultimo_acceso`.

La tabla `interventor` es la de usuarios (nombre por compatibilidad). Migración `V6__usuarios_apoderados.sql`: añade
`perfil`, `apellidos`, `dni`, `email`, `notas`, `debe_cambiar_password` y la tabla `apoderado_concejo`. La columna
`coordinacion` se mantiene sincronizada con `perfil = COORDINACION` (la usan las consultas de envíos).
La mesa guarda el nombre del concejo en texto; el permiso del apoderado une por ese nombre con la tabla `concejo`.

## Reglas de autorización de envíos

- Coordinación: siempre. Interventor: solo con la mesa asignada (403 si no). Apoderado: solo si el concejo de la mesa
  está entre los suyos (403 si no). Cada comprobación es una sola consulta `exists`.
- El bloqueo de "dato fijado por coordinación" (409) se aplica igual a interventores y apoderados.
- Un usuario con `activo = false` no puede entrar (login 401) y su token deja de valer (401).

## Contraseñas

- Al crear un usuario y al "reenviar contraseña" el servidor genera una clave temporal aleatoria (`SecureRandom`,
  10 caracteres sin ambiguos 0/O/1/l/I), guarda solo su hash BCrypt y marca `debe_cambiar_password = true`.
  La clave solo viaja en esa respuesta; no se guarda en claro ni se registra.
- La entrega va tras la interfaz `CanalPassword` (`servicio/CanalPassword.java`). La implementación por defecto
  la devuelve para que coordinación se la pase al usuario. Para enviarla por correo/SMS se registra otro bean
  `CanalPassword`; si `entregar` devuelve `null`, la respuesta no incluye la clave.
- Con `debe_cambiar_password = true`, el login devuelve un token **restringido** (scope `cambiar-password`) que solo
  vale para `POST /auth/cambiar-password`; el resto de llamadas responden 403
  `{"errores":["Debes cambiar la contraseña"]}`. Tras cambiarla hay que **volver a hacer login** (el token antiguo
  sigue siendo restringido).
  El panel de coordinación también lo gestiona: si el login trae `debeCambiarPassword`, muestra el paso «Cambiar tu
  contraseña» (con el token restringido) y, tras el 204, vuelve a entrar con la clave nueva; un 403 con ese mensaje
  en una sesión ya guardada la cierra.

## API

Errores con el formato habitual: `{"errores": ["..."]}`.

### Sesión

- `POST /auth/login {usuario, password}` →
  `{token, nombre, coordinacion, perfil, debeCambiarPassword}`.
- `POST /auth/cambiar-password {actual, nueva}` (nueva de 8 a 100 caracteres) → 204. 422 si `actual` es incorrecta o
  igual a `nueva`; 400 si `nueva` es corta.
- `GET /mis-mesas` → `{perfil, concejos: [{ine, nombre}], mesas: [MesaSalida], candidaturas}`. Para un apoderado,
  `mesas` son todas las de sus concejos (ordenadas por código) con `bloqueados`/`datosCoordinacion`; para los demás,
  `concejos = []`.

### Gestión (solo coordinación)

`Usuario` = `{id, usuario, perfil, nombre, apellidos, dni, telefono, email, notas, activo, debeCambiarPassword,
mesa: {codigo, concejo, colegio, localidad} | null, mesas: [{codigo, concejo, colegio, localidad}] (0 o 1, por compatibilidad), concejos: [{ine, nombre}]}`.

| Llamada | Resultado |
|---|---|
| `GET /coordinacion/usuarios?perfil=&q=&concejo=&page=&size=` | `{contenido: [Usuario], total}`. `q` busca (sin mayúsculas) en usuario, nombre, apellidos, dni, teléfono y email; `concejo` es el `ine` (interventores con mesa en él y apoderados suyos). `page` desde 0, `size` por defecto 25 (máx. 200). Orden apellidos, nombre. Sin `perfil` no incluye coordinación |
| `GET /coordinacion/usuarios/{id}` | `Usuario`; 404 si no existe |
| `POST /coordinacion/usuarios {usuario, perfil, nombre, apellidos?, dni?, telefono?, email?, notas?}` | 201 `{usuario: Usuario, passwordTemporal}`. `usuario`: `[a-z0-9._-]{3,64}` (400 si no); 409 si existe; 422 si `perfil = COORDINACION` |
| `PUT /coordinacion/usuarios/{id} {nombre, apellidos, dni, telefono, email, notas, activo}` | `Usuario` (no cambia `usuario` ni `perfil`) |
| `PUT /coordinacion/usuarios/{id}/mesa {mesa: codigo \| null}` | `Usuario`; sustituye su mesa (`null` la quita). 422 si no es interventor; 404 si la mesa no existe |
| `PUT /coordinacion/usuarios/{id}/mesas {mesas: [codigo]}` | Igual, con 0 o 1 códigos; con más, 422 `Un interventor solo puede tener una mesa asignada.` |
| `PUT /coordinacion/usuarios/{id}/concejos {concejos: [ine]}` | `Usuario`; sustituye los concejos. 422 si no es apoderado; 404 si un concejo no existe |
| `POST /coordinacion/usuarios/{id}/reenviar-password` | `{passwordTemporal}` |
| `GET /coordinacion/concejos` | `[{ine, nombre, circunscripcion, mesas}]` |
| `GET /coordinacion/mesas?concejo=<ine>` | `[{codigo, concejo, colegio, localidad, asignadoA: [{id, usuario, nombre, apellidos}]}]` (sin `concejo`, todas; `asignadoA` solo interventores activos) |

`PUT /coordinacion/usuarios/{id}/zonas {zonas: [id]}` (solo coordinación central): sustituye las zonas de un coordinador de zona
(422 si no lo es; 404 si una zona no existe). `perfil` admite `COORDINADOR_ZONA` en el alta (solo central). `Usuario` lleva además
`zonas: [{id, nombre}]` (vacío salvo en coordinadores de zona). `GET /coordinacion/usuarios` de un coordinador de zona solo
devuelve interventores y apoderados con alguna mesa o concejo suyo; `concejo` de otra zona da 403. `GET /coordinacion/concejos` y
`/coordinacion/mesas` se limitan igual. En la lista de coordinación central, por defecto, también salen los coordinadores de zona.

Modificar, asignar o reenviar la contraseña de un usuario de coordinación responde 403. Un token que no sea de
coordinación recibe 403 en todo `/coordinacion/**`.

## Datos de prueba

`DatosPrueba` crea un apoderado por concejo (`a` + ine, p. ej. `a33044`) con `CLAVE_PRUEBA`, asignado a su concejo y
sin obligación de cambiar la clave (los interventores `i0001`... llevan una mesa cada uno); en despliegues ya poblados crea al arrancar los que falten. `DatosDemo` (perfil
`dev`) añade `pedro` / `clave-pedro`, apoderado de Oviedo y Gijón, y `zona-oviedo` / `clave-zona`, coordinador de la zona de Oviedo
(JEZ-10). `DatosPrueba` crea además un coordinador de zona por Junta Electoral de Zona, `z01`..`z18` (`z` + número de la zona), con
`CLAVE_PRUEBA`, y deja una de cada 50 mesas sin interventor asignado (el usuario `iNNNN` existe pero sin mesa) para que el semáforo
de cobertura tenga ámbar; en despliegues ya poblados crea al arrancar los coordinadores que falten.
