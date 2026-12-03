package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.*;
import es.interventores.servidor.servicio.ErrorDeDatos;
import es.interventores.servidor.servicio.ServicioEnvios;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

/**
 * Apoderados y gestión de usuarios. Base H2 propia (la demo se crea de nuevo) para poder enviar y cambiar usuarios
 * sin afectar a las demás pruebas; los envíos se hacen con el servicio, sin pasar por Kafka.
 */
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:usuarios;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "interventores.kafka.espera-ms=100",
        "interventores.kafka.multiplicador=2",
        "interventores.kafka.intentos=3",
        "interventores.panel.intervalo-ms=0"})
class UsuariosApoderadosTest extends BaseApiTest {
    static final String OVIEDO = "33-044-01-001-A";
    static final String GIJON = "33-024-02-003-B";
    static final String VALDES = "33-076-01-001-A";

    @Autowired InterventorRepository usuarios;
    @Autowired MesaRepository mesas;
    @Autowired ServicioEnvios servicio;

    private static EnvioEntrada participacion(String mesa, int votantes) {
        return new EnvioEntrada(UUID.randomUUID(), mesa, TipoEnvio.PARTICIPACION_12, votantes, null, null, null,
                null, OffsetDateTime.now());
    }

    private static String json(String... pares) {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < pares.length; i += 2) {
            if (i > 0) sb.append(',');
            sb.append('"').append(pares[i]).append("\":").append(pares[i + 1]);
        }
        return sb.append('}').toString();
    }

    private ResultActions post(String url, String token, String cuerpo) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url)
                .header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(cuerpo));
    }

    private ResultActions put(String url, String token, String cuerpo) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put(url)
                .header("Authorization", token).contentType(MediaType.APPLICATION_JSON).content(cuerpo));
    }

    private String contenido(ResultActions r) throws Exception {
        return r.andReturn().getResponse().getContentAsString();
    }

    /** Crea un usuario por la API y devuelve su JSON ({@code usuario} y {@code passwordTemporal}). */
    private String crear(String coord, String usuario, String perfil) throws Exception {
        return contenido(post("/coordinacion/usuarios", coord, json("usuario", "\"" + usuario + "\"",
                "perfil", "\"" + perfil + "\"", "nombre", "\"Nombre\"", "apellidos", "\"Apellido Uno\"",
                "telefono", "\"600111222\"")).andExpect(status().isCreated()));
    }

    // ---- Apoderado: envíos y mis-mesas ----

    @Test
    void apoderadoEnviaEnCualquierMesaDeSuConcejoYNoEnOtro() throws Exception {
        var pedro = usuarios.findByUsuario("pedro").orElseThrow(); // Oviedo y Gijón
        assertEquals(Perfil.APODERADO, pedro.getPerfil());
        assertFalse(pedro.isCoordinacion());
        // Oviedo y Gijón: puede, aunque no sea su mesa
        servicio.comprobar(participacion(OVIEDO, 100), pedro);
        servicio.comprobar(participacion(GIJON, 100), pedro);
        // Valdés: no
        ErrorDeDatos e = assertThrows(ErrorDeDatos.class, () -> servicio.comprobar(participacion(VALDES, 100), pedro));
        assertEquals(HttpStatus.FORBIDDEN, e.getEstado());
        // Por HTTP (se rechaza antes de publicar nada)
        String token = login("pedro", "clave-pedro");
        post("/envios", token, ApiIntegracionTest.participacion(UUID.randomUUID(), VALDES, "PARTICIPACION_12", 100))
                .andExpect(status().isForbidden());
    }

    @Test
    void interventorSigueLimitadoASuMesa() throws Exception {
        var ana = usuarios.findByUsuario("ana").orElseThrow();
        servicio.comprobar(participacion(OVIEDO, 100), ana);
        ErrorDeDatos e = assertThrows(ErrorDeDatos.class, () -> servicio.comprobar(participacion(GIJON, 100), ana));
        assertEquals(HttpStatus.FORBIDDEN, e.getEstado());
    }

    @Test
    void apoderadoNoPuedeCambiarLoQueFijoCoordinacion() throws Exception {
        var coord = usuarios.findByUsuario("coordinacion").orElseThrow();
        var pedro = usuarios.findByUsuario("pedro").orElseThrow();
        servicio.guardar(participacion(GIJON, 50), coord);
        ErrorDeDatos e = assertThrows(ErrorDeDatos.class, () -> servicio.comprobar(participacion(GIJON, 60), pedro));
        assertEquals(HttpStatus.CONFLICT, e.getEstado());
        assertEquals(ServicioEnvios.MENSAJE_FIJADO_POR_COORDINACION, e.getErrores().get(0));
        // Otro tipo de la misma mesa sigue abierto
        servicio.comprobar(new EnvioEntrada(UUID.randomUUID(), GIJON, TipoEnvio.PARTICIPACION_14, 60, null, null,
                null, null, OffsetDateTime.now()), pedro);
    }

    @Test
    void misMesasDelApoderadoListaTodasLasMesasDeSusConcejos() throws Exception {
        String token = login("pedro", "clave-pedro");
        String r = contenido(mvc.perform(get("/mis-mesas").header("Authorization", token)).andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("APODERADO"))
                .andExpect(jsonPath("$.concejos[0].ine").value("33024"))
                .andExpect(jsonPath("$.concejos[0].nombre").value("Gijón"))
                .andExpect(jsonPath("$.concejos[1].ine").value("33044"))
                .andExpect(jsonPath("$.mesas.length()").value(2))
                .andExpect(jsonPath("$.mesas[0].codigo").value(GIJON))
                .andExpect(jsonPath("$.mesas[1].codigo").value(OVIEDO))
                .andExpect(jsonPath("$.mesas[0].bloqueados").isArray()));
        assertTrue(r.contains("candidaturasMunicipales"));
        // Interventor: perfil INTERVENTOR y sin concejos
        mvc.perform(get("/mis-mesas").header("Authorization", login("ana", "clave-ana"))).andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("INTERVENTOR"))
                .andExpect(jsonPath("$.concejos.length()").value(0))
                .andExpect(jsonPath("$.mesas.length()").value(1));
    }

    @Test
    void loginIncluyePerfilYDebeCambiarPassword() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("usuario", "\"pedro\"", "password", "\"clave-pedro\"")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("APODERADO"))
                .andExpect(jsonPath("$.coordinacion").value(false))
                .andExpect(jsonPath("$.debeCambiarPassword").value(false));
    }

    // ---- Gestión de usuarios ----

    @Test
    void soloCoordinacionGestionaUsuarios() throws Exception {
        String ana = login("ana", "clave-ana");
        mvc.perform(get("/coordinacion/usuarios").header("Authorization", ana)).andExpect(status().isForbidden());
        post("/coordinacion/usuarios", ana, "{}").andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/usuarios")).andExpect(status().isUnauthorized());
    }

    @Test
    void crearInterventorYAsignarMesas() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String creado = crear(coord, "nuevo.interv-1", "INTERVENTOR");
        long id = JsonPath.<Number>read(creado, "$.usuario.id").longValue();
        String temporal = JsonPath.read(creado, "$.passwordTemporal");
        assertEquals(10, temporal.length());
        assertEquals("INTERVENTOR", JsonPath.read(creado, "$.usuario.perfil"));
        assertEquals(true, JsonPath.read(creado, "$.usuario.debeCambiarPassword"));
        assertEquals("Apellido Uno", JsonPath.read(creado, "$.usuario.apellidos"));

        // Duplicado
        post("/coordinacion/usuarios", coord, json("usuario", "\"nuevo.interv-1\"", "perfil", "\"INTERVENTOR\"",
                "nombre", "\"X\"")).andExpect(status().isConflict());
        // Nombre de usuario inválido
        post("/coordinacion/usuarios", coord, json("usuario", "\"Mal Usuario\"", "perfil", "\"INTERVENTOR\"",
                "nombre", "\"X\"")).andExpect(status().isBadRequest());
        post("/coordinacion/usuarios", coord, json("usuario", "\"ab\"", "perfil", "\"INTERVENTOR\"",
                "nombre", "\"X\"")).andExpect(status().isBadRequest());
        // No se crea coordinación
        post("/coordinacion/usuarios", coord, json("usuario", "\"otra.coord\"", "perfil", "\"COORDINACION\"",
                "nombre", "\"X\"")).andExpect(status().isUnprocessableContent());

        // Mesas: solo interventores; 404 si no existe
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[\"" + GIJON + "\"]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas.length()").value(1))
                .andExpect(jsonPath("$.mesas[0].codigo").value(GIJON))
                .andExpect(jsonPath("$.mesas[0].concejo").value("Gijón"));
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[\"99-999-99-999-Z\"]"))
                .andExpect(status().isNotFound());
        put("/coordinacion/usuarios/" + id + "/concejos", coord, json("concejos", "[\"33044\"]"))
                .andExpect(status().isUnprocessableContent());

        // Modificar datos personales y dar de baja
        put("/coordinacion/usuarios/" + id, coord, json("nombre", "\"Marta\"", "apellidos", "\"Gómez Peña\"",
                "dni", "\"12345678Z\"", "telefono", "\"611222333\"", "email", "\"marta@example.org\"",
                "notas", "\"Suplente\"", "activo", "true"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nombre").value("Marta"))
                .andExpect(jsonPath("$.dni").value("12345678Z"))
                .andExpect(jsonPath("$.usuario").value("nuevo.interv-1"))
                .andExpect(jsonPath("$.perfil").value("INTERVENTOR"));
        put("/coordinacion/usuarios/" + id, coord, json("nombre", "\"Marta\"", "email", "\"no-es-correo\"", "activo", "true"))
                .andExpect(status().isBadRequest());
        put("/coordinacion/usuarios/" + id, coord, json("nombre", "\"Marta\"", "apellidos", "\"Gómez Peña\"",
                "activo", "false")).andExpect(status().isOk()).andExpect(jsonPath("$.activo").value(false));

        // Un usuario inactivo no puede entrar (ni con su clave temporal)
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("usuario", "\"nuevo.interv-1\"", "password", "\"" + temporal + "\"")))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/coordinacion/usuarios/" + id).header("Authorization", coord)).andExpect(status().isOk())
                .andExpect(jsonPath("$.activo").value(false));
        mvc.perform(get("/coordinacion/usuarios/999999").header("Authorization", coord)).andExpect(status().isNotFound());
    }

    @Test
    void crearApoderadoYAsignarConcejos() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String creado = crear(coord, "apod.nuevo", "APODERADO");
        long id = JsonPath.<Number>read(creado, "$.usuario.id").longValue();
        put("/coordinacion/usuarios/" + id + "/concejos", coord, json("concejos", "[\"33076\",\"33044\"]"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.concejos.length()").value(2))
                .andExpect(jsonPath("$.concejos[0].nombre").value("Oviedo"));
        put("/coordinacion/usuarios/" + id + "/concejos", coord, json("concejos", "[\"00000\"]"))
                .andExpect(status().isNotFound());
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[\"" + OVIEDO + "\"]"))
                .andExpect(status().isUnprocessableContent());

        // Con las dos credenciales cambiadas, el apoderado nuevo ve las mesas de Valdés y Oviedo
        var u = usuarios.findById(id).orElseThrow();
        servicio.comprobar(participacion(VALDES, 10), u);
        servicio.comprobar(participacion(OVIEDO, 10), u);
        assertThrows(ErrorDeDatos.class, () -> servicio.comprobar(participacion(GIJON, 10), u));
    }

    @Test
    void interventorSoloUnaMesa() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String creado = crear(coord, "una.mesa", "INTERVENTOR");
        long id = JsonPath.<Number>read(creado, "$.usuario.id").longValue();
        // Recién creado: sin mesa
        mvc.perform(get("/coordinacion/usuarios/" + id).header("Authorization", coord))
                .andExpect(jsonPath("$.mesas.length()").value(0)).andExpect(jsonPath("$.mesa").isEmpty());
        put("/coordinacion/usuarios/" + id + "/mesa", coord, json("mesa", "\"" + OVIEDO + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesa.codigo").value(OVIEDO))
                .andExpect(jsonPath("$.mesa.concejo").value("Oviedo"))
                .andExpect(jsonPath("$.mesas.length()").value(1));
        // Una segunda mesa sustituye a la primera
        put("/coordinacion/usuarios/" + id + "/mesa", coord, json("mesa", "\"" + GIJON + "\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesa.codigo").value(GIJON))
                .andExpect(jsonPath("$.mesas.length()").value(1))
                .andExpect(jsonPath("$.mesas[0].codigo").value(GIJON));
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[\"" + VALDES + "\"]"))
                .andExpect(jsonPath("$.mesa.codigo").value(VALDES));
        // Dos códigos: 422 y no cambia nada
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[\"" + OVIEDO + "\",\"" + GIJON + "\"]"))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errores[0]").value("Un interventor solo puede tener una mesa asignada."));
        mvc.perform(get("/coordinacion/usuarios/" + id).header("Authorization", coord))
                .andExpect(jsonPath("$.mesa.codigo").value(VALDES));
        // Mesa inexistente: 404
        put("/coordinacion/usuarios/" + id + "/mesa", coord, json("mesa", "\"99-999-99-999-Z\""))
                .andExpect(status().isNotFound());
        // null la quita
        put("/coordinacion/usuarios/" + id + "/mesa", coord, json("mesa", "null"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas.length()").value(0)).andExpect(jsonPath("$.mesa").isEmpty());
        // Varios interventores pueden compartir mesa
        String otro = crear(coord, "una.mesa2", "INTERVENTOR");
        long id2 = JsonPath.<Number>read(otro, "$.usuario.id").longValue();
        put("/coordinacion/usuarios/" + id + "/mesa", coord, json("mesa", "\"" + OVIEDO + "\"")).andExpect(status().isOk());
        put("/coordinacion/usuarios/" + id2 + "/mesa", coord, json("mesa", "\"" + OVIEDO + "\"")).andExpect(status().isOk());
    }

    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;

    @Test
    void restriccionUnicaEnBaseDeDatos() {
        Long interventor = jdbc.queryForObject("select id from interventor where usuario = 'ana'", Long.class);
        Long otraMesa = jdbc.queryForObject("select id from mesa where codigo = ?", Long.class, GIJON);
        assertThrows(org.springframework.dao.DataIntegrityViolationException.class,
                () -> jdbc.update("insert into asignacion(interventor_id, mesa_id) values (?, ?)", interventor, otraMesa));
    }

    @Test
    void listarConFiltrosYPaginacion() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        crear(coord, "lista.ap1", "APODERADO");
        String interv = crear(coord, "lista.in1", "INTERVENTOR");
        long idInterv = JsonPath.<Number>read(interv, "$.usuario.id").longValue();
        put("/coordinacion/usuarios/" + idInterv + "/mesas", coord, json("mesas", "[\"" + VALDES + "\"]"))
                .andExpect(status().isOk());

        // Sin coordinación en el listado
        mvc.perform(get("/coordinacion/usuarios").param("size", "200").header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contenido[?(@.usuario=='coordinacion')]").isEmpty())
                .andExpect(jsonPath("$.contenido[?(@.usuario=='ana')]").isNotEmpty());
        mvc.perform(get("/coordinacion/usuarios").param("perfil", "APODERADO").param("q", "LISTA.AP")
                        .header("Authorization", coord))
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.contenido[0].usuario").value("lista.ap1"));
        // Búsqueda por apellidos y por teléfono
        mvc.perform(get("/coordinacion/usuarios").param("q", "apellido uno").header("Authorization", coord))
                .andExpect(jsonPath("$.total", org.hamcrest.Matchers.greaterThanOrEqualTo(2)));
        mvc.perform(get("/coordinacion/usuarios").param("q", "%").header("Authorization", coord))
                .andExpect(jsonPath("$.total").value(0));
        // Concejo: interventor con mesa en Valdés
        mvc.perform(get("/coordinacion/usuarios").param("concejo", "33076").header("Authorization", coord))
                .andExpect(jsonPath("$.contenido[?(@.usuario=='lista.in1')]").isNotEmpty())
                .andExpect(jsonPath("$.contenido[?(@.usuario=='ana')]").isEmpty());
        // Concejo: apoderado pedro en Oviedo
        mvc.perform(get("/coordinacion/usuarios").param("concejo", "33044").param("perfil", "APODERADO")
                        .header("Authorization", coord))
                .andExpect(jsonPath("$.contenido[?(@.usuario=='pedro')]").isNotEmpty());
        // Paginación
        mvc.perform(get("/coordinacion/usuarios").param("size", "1").param("page", "1").header("Authorization", coord))
                .andExpect(jsonPath("$.contenido.length()").value(1))
                .andExpect(jsonPath("$.total", org.hamcrest.Matchers.greaterThanOrEqualTo(4)));
    }

    @Test
    void usuariosDeCoordinacionNoSeModificanPorLaApi() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        long id = usuarios.findByUsuario("coordinacion").orElseThrow().getId();
        put("/coordinacion/usuarios/" + id, coord, json("nombre", "\"X\"", "activo", "false")).andExpect(status().isForbidden());
        put("/coordinacion/usuarios/" + id + "/mesas", coord, json("mesas", "[]")).andExpect(status().isForbidden());
        post("/coordinacion/usuarios/" + id + "/reenviar-password", coord, "").andExpect(status().isForbidden());
        // Sigue entrando con su clave
        login("coordinacion", "cambiar-esto");
    }

    @Test
    void reenviarPasswordObligaACambiarla() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String creado = crear(coord, "reenvio.ap", "APODERADO");
        long id = JsonPath.<Number>read(creado, "$.usuario.id").longValue();
        put("/coordinacion/usuarios/" + id + "/concejos", coord, json("concejos", "[\"33076\"]")).andExpect(status().isOk());

        String temporal = JsonPath.read(post("/coordinacion/usuarios/" + id + "/reenviar-password", coord, "")
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.passwordTemporal");
        assertEquals(10, temporal.length());
        assertTrue(temporal.matches("[A-HJ-NP-Za-km-z2-9]{10}"), temporal);
        // La clave anterior (la de creación) ya no sirve
        String anterior = JsonPath.read(creado, "$.passwordTemporal");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("usuario", "\"reenvio.ap\"", "password", "\"" + anterior + "\"")))
                .andExpect(status().isUnauthorized());

        // Con la temporal entra, pero el token solo sirve para cambiar la clave
        String cuerpo = contenido(mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json("usuario", "\"reenvio.ap\"", "password", "\"" + temporal + "\"")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.debeCambiarPassword").value(true))
                .andExpect(jsonPath("$.perfil").value("APODERADO")));
        String restringido = "Bearer " + JsonPath.<String>read(cuerpo, "$.token");
        mvc.perform(get("/mis-mesas").header("Authorization", restringido)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errores[0]").value("Debes cambiar la contraseña"));
        post("/envios", restringido, ApiIntegracionTest.participacion(UUID.randomUUID(), VALDES, "PARTICIPACION_12", 1))
                .andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/usuarios").header("Authorization", restringido)).andExpect(status().isForbidden());

        // Cambio de contraseña: valida la actual y la longitud
        post("/auth/cambiar-password", restringido, json("actual", "\"incorrecta1\"", "nueva", "\"NuevaClave123\""))
                .andExpect(status().isUnprocessableContent());
        post("/auth/cambiar-password", restringido, json("actual", "\"" + temporal + "\"", "nueva", "\"corta\""))
                .andExpect(status().isBadRequest());
        post("/auth/cambiar-password", restringido, json("actual", "\"" + temporal + "\"", "nueva", "\"NuevaClave123\""))
                .andExpect(status().isNoContent());

        // Ya sin la restricción al volver a entrar
        String normal = login("reenvio.ap", "NuevaClave123");
        mvc.perform(get("/mis-mesas").header("Authorization", normal)).andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas[0].codigo").value(VALDES));
        mvc.perform(get("/coordinacion/usuarios/" + id).header("Authorization", coord))
                .andExpect(jsonPath("$.debeCambiarPassword").value(false));
        // Un usuario normal también puede cambiarla
        post("/auth/cambiar-password", normal, json("actual", "\"NuevaClave123\"", "nueva", "\"OtraClave456\""))
                .andExpect(status().isNoContent());
        login("reenvio.ap", "OtraClave456");
    }

    @Test
    void concejosYMesasParaLosSelectores() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        mvc.perform(get("/coordinacion/concejos").header("Authorization", coord)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[?(@.ine=='33044')].nombre").value("Oviedo"))
                .andExpect(jsonPath("$[?(@.ine=='33044')].circunscripcion").value("Central"))
                .andExpect(jsonPath("$[?(@.ine=='33044')].mesas").value(1));
        mvc.perform(get("/coordinacion/mesas").param("concejo", "33044").header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].codigo").value(OVIEDO))
                .andExpect(jsonPath("$[0].asignadoA[0].usuario").value("ana"));
        mvc.perform(get("/coordinacion/mesas").header("Authorization", coord)).andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3));
        mvc.perform(get("/coordinacion/mesas").header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isForbidden());
    }

    @Test
    void mesasPendientesIncluyeApoderadosDelConcejo() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_18").header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.codigo=='" + OVIEDO + "')].interventores[0].perfil").value("INTERVENTOR"))
                .andExpect(jsonPath("$[?(@.codigo=='" + OVIEDO + "')].interventores[0].nombre").value("Ana"))
                .andExpect(jsonPath("$[?(@.codigo=='" + OVIEDO + "')].interventores[?(@.nombre=='Pedro')].perfil").value("APODERADO"))
                .andExpect(jsonPath("$[?(@.codigo=='" + OVIEDO + "')].interventores[?(@.nombre=='Pedro')].telefono").value("600000003"));
    }
}
