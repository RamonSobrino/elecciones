package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Las dos elecciones en la misma mesa: escrutinio autonómico y escrutinio municipal separados. */
class MunicipalApiTest extends BaseApiTest {
    // Valdés (Occidental, 21 concejales). Solo esta prueba envía escrutinios municipales a esta mesa.
    static final String MESA = "33-076-01-001-A";

    static String municipal(UUID uuid, String mesa, String votosJson, int blancos, int nulos, int votantes) {
        return """
                {"uuidCliente":"%s","mesa":"%s","tipo":"ESCRUTINIO_MUNICIPAL","votantes":%d,"votosBlancos":%d,"votosNulos":%d,
                 "votosCandidaturas":%s,
                 "observaciones":"","creadoEnMovil":"2026-05-17T21:00:00+02:00"}
                """.formatted(uuid, mesa, votantes, blancos, nulos, votosJson);
    }

    private String panel(String token) throws Exception {
        return mvc.perform(get("/coordinacion/panel").header("Authorization", token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void misMesasTraeLasCandidaturasMunicipalesDelConcejo() throws Exception {
        String ana = login("ana", "clave-ana");
        mvc.perform(get("/mis-mesas").header("Authorization", ana)).andExpect(status().isOk())
                .andExpect(jsonPath("$.candidaturas[0].siglas").value("PARTIDO-A"))
                .andExpect(jsonPath("$.mesas[0].candidaturasMunicipales[2].siglas").value("LOCAL-X"))
                .andExpect(jsonPath("$.mesas[0].candidaturasMunicipales[2].orden").value(3));
    }

    @Test
    void autonomicoYMunicipalConviven() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        UUID auto = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.escrutinio(auto, MESA, 150, 90, 30, 6, 4, 280)))
                .andExpect(status().isAccepted());
        esperarEstado(coord, auto, "GUARDADO");
        String antes = panel(coord);
        String cj = "$.circunscripciones[1].concejos[0]";
        Object repartoAntes = JsonPath.read(antes, "$.circunscripciones[1].reparto");
        int votosAntes = JsonPath.<Integer>read(antes, cj + ".votos.PARTIDO-A");

        UUID mun = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(municipal(mun, MESA, "{\"PARTIDO-A\":100,\"PARTIDO-B\":60,\"LOCAL-X\":100}", 6, 4, 270)))
                .andExpect(status().isAccepted());
        esperarEstado(coord, mun, "GUARDADO");

        String d = panel(coord);
        String mesa = cj + ".mesas[0]";
        assertEquals(280, JsonPath.<Integer>read(d, mesa + ".escrutinio.votantes"));
        assertEquals(270, JsonPath.<Integer>read(d, mesa + ".escrutinioMunicipal.votantes"));
        assertEquals(100, JsonPath.<Integer>read(d, mesa + ".escrutinioMunicipal.votos.LOCAL-X"));
        assertEquals(1, JsonPath.<Integer>read(d, mesa + ".escrutinioMunicipal.version"));
        assertNotNull(JsonPath.read(d, mesa + ".escrutinioMunicipal.recibidoEn"));
        // El autonómico no se ve alterado por el municipal
        assertEquals(repartoAntes, JsonPath.read(d, "$.circunscripciones[1].reparto"));
        assertEquals(votosAntes, JsonPath.<Integer>read(d, cj + ".votos.PARTIDO-A"));
        assertEquals(List.of("PARTIDO-A", "PARTIDO-B", "PARTIDO-C"), JsonPath.<List<String>>read(d, "$.candidaturas[*].siglas"));
        // Concejo: bloque municipal y reparto de concejales con las siglas municipales
        assertEquals(1, JsonPath.<Integer>read(d, cj + ".mesasEscrutadasMunicipal"));
        assertEquals(300, JsonPath.<Integer>read(d, cj + ".censoEscrutadoMunicipal"));
        assertTrue(JsonPath.<Integer>read(d, "$.asturias.mesasEscrutadasMunicipal") >= 1);
        assertEquals(1, JsonPath.<Integer>read(d, cj + ".municipal.mesasEscrutadas"));
        assertEquals(270, JsonPath.<Integer>read(d, cj + ".municipal.votantes"));
        assertEquals(6, JsonPath.<Integer>read(d, cj + ".municipal.blancos"));
        assertEquals(4, JsonPath.<Integer>read(d, cj + ".municipal.nulos"));
        assertEquals(60, JsonPath.<Integer>read(d, cj + ".municipal.votos.PARTIDO-B"));
        String rc = cj + ".repartoConcejales";
        assertEquals(266, JsonPath.<Integer>read(d, rc + ".validos"));
        int a = JsonPath.<Integer>read(d, rc + ".escanos.PARTIDO-A");
        int b = JsonPath.<Integer>read(d, rc + ".escanos.PARTIDO-B");
        int local = JsonPath.<Integer>read(d, rc + ".escanos.LOCAL-X");
        assertEquals(21, a + b + local);
        assertTrue(local >= 8 && a >= 8 && b >= 4, a + "/" + b + "/" + local);
        assertThrows(com.jayway.jsonpath.PathNotFoundException.class, () -> JsonPath.read(d, rc + ".escanos.PARTIDO-C"));

        // mesas-pendientes acepta el tipo nuevo
        String pend = mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "ESCRUTINIO_MUNICIPAL")
                        .header("Authorization", coord)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(JsonPath.<List<String>>read(pend, "$[*].codigo").stream().noneMatch(MESA::equals));
        String res = mvc.perform(get("/resultados").header("Authorization", coord)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(List.of(270), JsonPath.<List<Integer>>read(res, "$.mesas[?(@.mesa=='" + MESA + "')].votantesEscrutinioMunicipal"));
    }

    @Test
    void siglaAutonomicaEnElMunicipalEs422() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(municipal(UUID.randomUUID(), MESA,
                                "{\"PARTIDO-A\":100,\"PARTIDO-B\":60,\"PARTIDO-C\":100}", 6, 4, 270)))
                .andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errores[0]").value(org.hamcrest.Matchers.containsString("PARTIDO-C")));
    }
}
