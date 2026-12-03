package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import es.interventores.servidor.dominio.*;

/** Comprueba los datos de la prueba general de Asturias (con DatosDemo desactivado). */
@SpringBootTest(properties = {
        // Base H2 propia: la de los demás tests (elecciones) es compartida en la JVM y ya tiene datos demo.
        "spring.datasource.url=jdbc:h2:mem:prueba;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "interventores.datos-demo=false",
        "interventores.datos-prueba=true",
        "interventores.clave-prueba=clave-de-prueba-1",
        "interventores.clave-coordinacion=clave-coordinacion-1",
        "interventores.kafka.espera-ms=100",
        "interventores.kafka.multiplicador=2",
        "interventores.kafka.intentos=3"})
class DatosPruebaTest extends BaseApiTest {
    @Autowired MesaRepository mesas;
    @Autowired CircunscripcionRepository circunscripciones;
    @Autowired CandidaturaRepository candidaturas;
    @Autowired InterventorRepository interventores;

    @Test
    void creaMesasInterventoresYCircunscripciones() throws Exception {
        long esperadas = 0;
        long censoTotal = 0;
        try (var r = new BufferedReader(new InputStreamReader(
                new ClassPathResource("prueba/concejos-asturias.csv").getInputStream(), StandardCharsets.UTF_8))) {
            r.readLine();
            String l;
            while ((l = r.readLine()) != null) {
                if (l.isBlank()) continue;
                int censo = Integer.parseInt(l.split(";")[3]);
                esperadas += (censo + 599) / 600;
                censoTotal += censo;
            }
        }
        var todas = mesas.findAll();
        assertEquals(esperadas, todas.size());
        assertTrue(todas.size() > 1300 && todas.size() < 1600);
        assertEquals(todas.size(), new HashSet<>(todas.stream().map(Mesa::getCodigo).toList()).size(), "códigos únicos");
        assertEquals(censoTotal, todas.stream().mapToLong(Mesa::getCenso).sum(), "el censo se reparte completo");
        assertEquals(3, circunscripciones.count());
        assertEquals(6, candidaturas.count());
        assertEquals(todas.size() + 1, interventores.count());
        assertTrue(interventores.findByUsuario("coordinacion").orElseThrow().isCoordinacion());
        assertTrue(todas.stream().map(Mesa::getCodigo).collect(Collectors.toSet()).contains("33-044-01-001-A"));
    }

    @Test
    void i0001PuedeEntrarYVerSuMesa() throws Exception {
        String token = login("i0001", "clave-de-prueba-1");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/mis-mesas").header("Authorization", token))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        login("coordinacion", "clave-coordinacion-1");
    }
}
