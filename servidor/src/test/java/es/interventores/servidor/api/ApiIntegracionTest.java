package es.interventores.servidor.api;

import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ApiIntegracionTest {
    static final String MESA1 = "33-044-01-001-A";
    static final String MESA2 = "33-024-02-003-B";

    @Autowired MockMvc mvc;

    String login(String usuario, String clave) throws Exception {
        String cuerpo = mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"%s\",\"password\":\"%s\"}".formatted(usuario, clave)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.<String>read(cuerpo, "$.token");
    }

    static String escrutinio(UUID uuid, String mesa, int a, int b, int c, int blancos, int nulos, int votantes) {
        return """
                {"uuidCliente":"%s","mesa":"%s","tipo":"ESCRUTINIO","votantes":%d,"votosBlancos":%d,"votosNulos":%d,
                 "votosCandidaturas":{"PARTIDO-A":%d,"PARTIDO-B":%d,"PARTIDO-C":%d},
                 "observaciones":"","creadoEnMovil":"2026-05-17T21:00:00+02:00"}
                """.formatted(uuid, mesa, votantes, blancos, nulos, a, b, c);
    }

    static String participacion(UUID uuid, String mesa, String tipo, int votantes) {
        return """
                {"uuidCliente":"%s","mesa":"%s","tipo":"%s","votantes":%d,"creadoEnMovil":"2026-05-17T14:00:00+02:00"}
                """.formatted(uuid, mesa, tipo, votantes);
    }

    @Test @Order(1)
    void saludPublico() throws Exception {
        mvc.perform(get("/salud")).andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ok"));
    }

    @Test @Order(2)
    void loginIncorrecto() throws Exception {
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"ana\",\"password\":\"mala\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errores[0]").value("Usuario o contraseña incorrectos"));
    }

    @Test @Order(3)
    void loginSinCuerpoValido() throws Exception {
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"usuario\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errores", not(empty())));
    }

    @Test @Order(4)
    void sinTokenEs401() throws Exception {
        mvc.perform(get("/mis-mesas")).andExpect(status().isUnauthorized());
        mvc.perform(post("/envios").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test @Order(5)
    void misMesas() throws Exception {
        mvc.perform(get("/mis-mesas").header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas", hasSize(1)))
                .andExpect(jsonPath("$.mesas[0].codigo").value(MESA1))
                .andExpect(jsonPath("$.mesas[0].circunscripcion").value("Central"))
                .andExpect(jsonPath("$.candidaturas", hasSize(3)))
                .andExpect(jsonPath("$.candidaturas[0].siglas").value("PARTIDO-A"));
    }

    @Test @Order(6)
    void envioDuplicadoYCorreccion() throws Exception {
        String ana = login("ana", "clave-ana");
        UUID uuid = UUID.randomUUID();
        String cuerpo = escrutinio(uuid, MESA1, 250, 150, 50, 10, 5, 465);
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.duplicado").value(false));
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.duplicado").value(true));
        // Corrección: otro uuid, misma mesa y tipo
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                        .content(escrutinio(UUID.randomUUID(), MESA1, 260, 150, 50, 10, 5, 475)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.version").value(2));
    }

    @Test @Order(7)
    void sumasQueNoCuadran() throws Exception {
        mvc.perform(post("/envios").header("Authorization", login("ana", "clave-ana"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrutinio(UUID.randomUUID(), MESA1, 250, 150, 50, 10, 5, 400)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errores[0]", containsString("Las sumas no cuadran")));
    }

    @Test @Order(8)
    void superaElCenso() throws Exception {
        mvc.perform(post("/envios").header("Authorization", login("ana", "clave-ana"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrutinio(UUID.randomUUID(), MESA1, 300, 150, 50, 10, 5, 515)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errores[0]", containsString("superan el censo")));
    }

    @Test @Order(9)
    void mesaNoAsignada() throws Exception {
        mvc.perform(post("/envios").header("Authorization", login("ana", "clave-ana"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(escrutinio(UUID.randomUUID(), MESA2, 250, 150, 50, 10, 5, 465)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errores[0]", containsString("No tienes asignada")));
    }

    @Test @Order(10)
    void mismoUuidConOtraMesa() throws Exception {
        String luis = login("luis", "clave-luis");
        UUID uuid = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", luis).contentType(MediaType.APPLICATION_JSON)
                        .content(escrutinio(uuid, MESA2, 250, 150, 50, 10, 5, 465)))
                .andExpect(status().isCreated());
        mvc.perform(post("/envios").header("Authorization", luis).contentType(MediaType.APPLICATION_JSON)
                        .content(participacion(uuid, MESA2, "PARTICIPACION_14", 100)))
                .andExpect(status().isConflict());
    }

    @Test @Order(11)
    void resultadosSoloCoordinacion() throws Exception {
        mvc.perform(get("/resultados").header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isForbidden());
        // Mesa 1 usa la versión 2 (260 + 150 + 50 = 460 candidaturas); Mesa 2 la versión 1 (450).
        mvc.perform(get("/resultados").header("Authorization", login("coordinacion", "cambiar-esto")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.asturias.mesasEscrutadas").value(2))
                .andExpect(jsonPath("$.asturias.votos['PARTIDO-A']").value(510))
                .andExpect(jsonPath("$.asturias.votantes").value(475 + 465))
                .andExpect(jsonPath("$.porCircunscripcion.Central.escanos['PARTIDO-A']", greaterThan(0)))
                .andExpect(jsonPath("$.mesas", hasSize(3)));
    }

    @Test @Order(12)
    void mesasPendientes() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        // Otras clases de prueba pueden haber enviado a la mesa de Valdés, así que se compara de forma relativa.
        String antes = mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_18")
                        .header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.codigo=='33-024-02-003-B')].interventores[0].nombre").value("Luis"))
                .andExpect(jsonPath("$[?(@.codigo=='33-024-02-003-B')].interventores[0].telefono").value("600000002"))
                .andExpect(jsonPath("$[?(@.codigo=='" + MESA1 + "')]", hasSize(1)))
                .andReturn().getResponse().getContentAsString();
        int total = JsonPath.<java.util.List<Object>>read(antes, "$").size();
        mvc.perform(post("/envios").header("Authorization", login("ana", "clave-ana"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(participacion(UUID.randomUUID(), MESA1, "PARTICIPACION_18", 300)))
                .andExpect(status().isCreated());
        mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_18")
                        .header("Authorization", coord))
                .andExpect(jsonPath("$", hasSize(total - 1)))
                .andExpect(jsonPath("$[*].codigo", not(hasItem(MESA1))));
        mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_18")
                        .header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "RARO").header("Authorization", coord))
                .andExpect(status().is4xxClientError());
    }
}
