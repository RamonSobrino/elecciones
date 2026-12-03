package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

/** Panel de coordinación: estructura, versión, totales por ámbito, reparto y avisos en directo (SSE). */
class PanelApiTest extends BaseApiTest {
    // Valdés (Occidental, 6 escaños): ninguna otra prueba envía escrutinios a esta mesa.
    static final String MESA = "33-076-01-001-A";

    private String panel(String token) throws Exception {
        return mvc.perform(get("/coordinacion/panel").header("Authorization", token))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void interventorNoVeElPanel() throws Exception {
        String ana = login("ana", "clave-ana");
        mvc.perform(get("/coordinacion/panel").header("Authorization", ana)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/panel/eventos").header("Authorization", ana)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/panel")).andExpect(status().isUnauthorized());
    }

    @Test
    void estructuraYReparto() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String antes = panel(coord);
        assertEquals(List.of("Central", "Occidental", "Oriental"), JsonPath.<List<String>>read(antes, "$.circunscripciones[*].nombre"));
        assertEquals(List.of("PARTIDO-A", "PARTIDO-B", "PARTIDO-C"), JsonPath.<List<String>>read(antes, "$.candidaturas[*].siglas"));
        assertEquals(34, JsonPath.<Integer>read(antes, "$.circunscripciones[0].escanosEnJuego"));
        assertEquals(3.0, JsonPath.<Double>read(antes, "$.circunscripciones[0].barrera"));
        assertEquals(List.of("Gijón", "Oviedo"), JsonPath.<List<String>>read(antes, "$.circunscripciones[0].concejos[*].nombre"));
        assertEquals(3, JsonPath.<Integer>read(antes, "$.asturias.mesas"));
        assertEquals(1, JsonPath.<Integer>read(antes, "$.circunscripciones[1].mesas"));
        assertEquals(1, JsonPath.<List<Object>>read(antes, "$.circunscripciones[1].concejos[0].mesas").size());
        assertNull(JsonPath.read(antes, "$.circunscripciones[1].concejos[0].mesas[0].escrutinio"));
        int versionAntes = JsonPath.<Number>read(antes, "$.version").intValue();
        int votosAntesA = JsonPath.<Number>read(antes, "$.asturias.votos.PARTIDO-A").intValue();

        UUID uuid = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.escrutinio(uuid, MESA, 150, 90, 30, 6, 4, 280)))
                .andExpect(status().isAccepted());
        esperarEstado(coord, uuid, "GUARDADO");

        String d = panel(coord);
        assertTrue(JsonPath.<Number>read(d, "$.version").intValue() > versionAntes, "la versión sube");
        // Mesa
        String mesa = "$.circunscripciones[1].concejos[0].mesas[0]";
        assertEquals(MESA, JsonPath.read(d, mesa + ".codigo"));
        assertEquals(280, JsonPath.<Integer>read(d, mesa + ".escrutinio.votantes"));
        assertEquals(150, JsonPath.<Integer>read(d, mesa + ".escrutinio.votos.PARTIDO-A"));
        assertEquals(1, JsonPath.<Integer>read(d, mesa + ".escrutinio.version"));
        // Concejo y circunscripción
        for (String ambito : List.of("$.circunscripciones[1].concejos[0]", "$.circunscripciones[1]")) {
            assertEquals(1, JsonPath.<Integer>read(d, ambito + ".mesasEscrutadas"));
            assertEquals(300, JsonPath.<Integer>read(d, ambito + ".censoEscrutado"));
            assertEquals(280, JsonPath.<Integer>read(d, ambito + ".votantes"));
            assertEquals(6, JsonPath.<Integer>read(d, ambito + ".blancos"));
            assertEquals(4, JsonPath.<Integer>read(d, ambito + ".nulos"));
            assertEquals(150, JsonPath.<Integer>read(d, ambito + ".votos.PARTIDO-A"));
            assertEquals(90, JsonPath.<Integer>read(d, ambito + ".votos.PARTIDO-B"));
        }
        // Reparto D'Hondt de Occidental (6 escaños): A 150, B 90 -> A 4, B 2; último A (37,5); siguiente B (30)
        String rep = "$.circunscripciones[1].reparto";
        assertEquals(4, JsonPath.<Integer>read(d, rep + ".escanos.PARTIDO-A"));
        assertEquals(2, JsonPath.<Integer>read(d, rep + ".escanos.PARTIDO-B"));
        assertEquals(0, JsonPath.<Integer>read(d, rep + ".escanos.PARTIDO-C"));
        assertEquals(276, JsonPath.<Integer>read(d, rep + ".validos"));
        assertEquals(9, JsonPath.<Integer>read(d, rep + ".votosBarrera"));
        assertEquals(List.of("PARTIDO-A", "PARTIDO-B", "PARTIDO-C"), JsonPath.<List<String>>read(d, rep + ".superanBarrera"));
        assertEquals("PARTIDO-A", JsonPath.read(d, rep + ".ultimoEscano.siglas"));
        assertEquals(37.5, JsonPath.<Double>read(d, rep + ".ultimoEscano.cociente"));
        assertEquals("PARTIDO-B", JsonPath.read(d, rep + ".siguiente.siglas"));
        assertEquals(30.0, JsonPath.<Double>read(d, rep + ".siguiente.cociente"));
        assertEquals(23, JsonPath.<Integer>read(d, rep + ".siguiente.votosQueFaltan"));
        // Asturias: suma de todas las circunscripciones (otras pruebas pueden haber enviado escrutinios a otras mesas)
        assertEquals(votosAntesA + 150, JsonPath.<Number>read(d, "$.asturias.votos.PARTIDO-A").intValue());
        assertTrue(JsonPath.<Number>read(d, "$.asturias.mesasEscrutadas").intValue() >= 1);
        assertTrue(JsonPath.<Number>read(d, "$.asturias.escanos.PARTIDO-A").intValue() >= 4);
        // Concejo (Valdés, 21 concejales en la demo): proyección con barrera del 5 %
        assertEquals(5.0, JsonPath.<Double>read(d, "$.barreraConcejales"));
        String cj = "$.circunscripciones[1].concejos[0]";
        assertEquals("33076", JsonPath.read(d, cj + ".ine"));
        assertEquals(21, JsonPath.<Integer>read(d, cj + ".concejales"));
        String rc = cj + ".repartoConcejales";
        assertEquals(276, JsonPath.<Integer>read(d, rc + ".validos"));
        assertEquals(14, JsonPath.<Integer>read(d, rc + ".votosBarrera"));
        assertEquals(List.of("PARTIDO-A", "PARTIDO-B", "PARTIDO-C"), JsonPath.<List<String>>read(d, rc + ".superanBarrera"));
        int ca = JsonPath.<Integer>read(d, rc + ".escanos.PARTIDO-A");
        int cb = JsonPath.<Integer>read(d, rc + ".escanos.PARTIDO-B");
        int cc = JsonPath.<Integer>read(d, rc + ".escanos.PARTIDO-C");
        assertEquals(21, ca + cb + cc);
        assertEquals(12, ca);
        assertEquals(7, cb);
        assertEquals(2, cc);
        assertNotNull(JsonPath.read(d, rc + ".ultimoEscano.siglas"));
        // Sin cambios, la versión es la misma (panel en caché)
        assertEquals(JsonPath.<Number>read(d, "$.version").intValue(), JsonPath.<Number>read(panel(coord), "$.version").intValue());
    }

    @Test
    void eventosEmiteLaVersionInicial() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        MvcResult r = mvc.perform(get("/coordinacion/panel/eventos").header("Authorization", coord)
                        .accept(MediaType.TEXT_EVENT_STREAM))
                .andExpect(request().asyncStarted())
                .andExpect(status().isOk())
                .andReturn();
        assertTrue(r.getResponse().getContentType().startsWith("text/event-stream"), r.getResponse().getContentType());
        String cuerpo = r.getResponse().getContentAsString();
        assertTrue(cuerpo.contains("event:version"), cuerpo);
        assertTrue(cuerpo.matches("(?s).*data:\\{\"version\":\\d+}.*"), cuerpo);
    }

    @Test
    void participacionDe12Y16SeGuardaYSeVeEnElPanel() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        for (var par : List.of(java.util.Map.entry("PARTICIPACION_12", 40), java.util.Map.entry("PARTICIPACION_16", 120))) {
            UUID uuid = UUID.randomUUID();
            mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                            .content(ApiIntegracionTest.participacion(uuid, MESA, par.getKey(), par.getValue())))
                    .andExpect(status().isAccepted());
            esperarEstado(coord, uuid, "GUARDADO");
        }
        String d = panel(coord);
        String mesa = "$.circunscripciones[1].concejos[0].mesas[0]";
        assertEquals(40, JsonPath.<Integer>read(d, mesa + ".p12"));
        assertEquals(120, JsonPath.<Integer>read(d, mesa + ".p16"));
        assertTrue(d.contains("\"localidad\":") && d.contains("\"direccion\":"));
        for (String ambito : List.of(mesa.replace(".mesas[0]", ""), "$.circunscripciones[1]", "$.asturias")) {
            assertTrue(JsonPath.<Number>read(d, ambito + ".mesas12").intValue() >= 1, ambito);
            assertTrue(JsonPath.<Number>read(d, ambito + ".votantes12").intValue() >= 40, ambito);
            assertTrue(JsonPath.<Number>read(d, ambito + ".censo12").intValue() >= 300, ambito);
            assertTrue(JsonPath.<Number>read(d, ambito + ".mesas16").intValue() >= 1, ambito);
            assertTrue(JsonPath.<Number>read(d, ambito + ".votantes16").intValue() >= 120, ambito);
            assertTrue(JsonPath.<Number>read(d, ambito + ".censo16").intValue() >= 300, ambito);
        }
        // /resultados y mesas-pendientes aceptan los nuevos tipos
        String res = mvc.perform(get("/resultados").header("Authorization", coord)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(List.of(40), JsonPath.<List<Integer>>read(res, "$.mesas[?(@.mesa=='" + MESA + "')].participacion12"));
        assertEquals(List.of(120), JsonPath.<List<Integer>>read(res, "$.mesas[?(@.mesa=='" + MESA + "')].participacion16"));
        String pend = mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_12")
                        .header("Authorization", coord)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertTrue(JsonPath.<List<String>>read(pend, "$[*].codigo").stream().noneMatch(MESA::equals));
        mvc.perform(get("/coordinacion/mesas-pendientes").param("tipo", "PARTICIPACION_16").header("Authorization", coord))
                .andExpect(status().isOk());
    }
}
