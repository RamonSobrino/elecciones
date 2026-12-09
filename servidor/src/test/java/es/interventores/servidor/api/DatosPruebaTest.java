package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashSet;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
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
    @Autowired ConcejoRepository concejos;
    @Autowired ZonaRepository zonas;

    @Test
    void creaMesasInterventoresYCircunscripciones() throws Exception {
        var todas = mesas.findAll();
        assertEquals(1443, todas.size());
        assertEquals(todas.size(), new HashSet<>(todas.stream().map(Mesa::getCodigo).toList()).size(), "códigos únicos");
        assertEquals(3, circunscripciones.count());
        assertEquals(6, candidaturas.autonomicas().size());
        assertEquals(78 * 5 + count(5000) + count(20000), candidaturas.todasMunicipales().size());
        assertEquals(todas.size() + 78 + 18 + 1, interventores.count());
        assertTrue(interventores.findByUsuario("coordinacion").orElseThrow().isCoordinacion());
        assertTrue(interventores.findByUsuario("i1443").isPresent());
        assertTrue(interventores.findByUsuario("i1444").isEmpty());

        // Allande: mesa B de la sección 01-001, en el colegio de Berducedo.
        var allande = mesas.findByCodigo("33-001-01-001-B").orElseThrow();
        assertEquals("Allande", allande.getConcejo());
        assertEquals("EDIFICIO ESCOLAR DE BERDUCEDO", allande.getColegio());
        assertEquals("BERDUCEDO", allande.getLocalidad());
        assertEquals("BERDUCEDO S/N, 33887 ALLANDE", allande.getDireccion());
        assertEquals(352, allande.getCenso());
        assertEquals("Occidental", mesas.todasConCircunscripcion().stream()
                .filter(m -> m.getCodigo().equals(allande.getCodigo())).findFirst().orElseThrow()
                .getCircunscripcion().getNombre());

        // Oviedo: facultad de Psicología, sección 01-001.
        var oviedo = mesas.findByCodigo("33-044-01-001-A").orElseThrow();
        assertEquals("Oviedo", oviedo.getConcejo());
        assertEquals("FACULTAD DE PSICOLOGIA", oviedo.getColegio());
        assertEquals("OVIEDO/UVIÉU", oviedo.getLocalidad());
        assertTrue(oviedo.getDireccion().contains("PLAZA FEIJOO"));
        assertEquals(464, oviedo.getCenso());
        assertTrue(todas.stream().allMatch(m -> m.getColegio() != null && !m.getColegio().isBlank()));
        // Algunas mesas oficiales no traen localidad: queda nula
        assertEquals(6, todas.stream().filter(m -> m.getLocalidad() == null).count());
    }

    private long count(int censoMinimo) {
        // Concejos con censo >= censoMinimo: FORO (5000) y PODEMOS (20000)
        String sigla = censoMinimo == 5000 ? "FORO" : "PODEMOS";
        return candidaturas.todasMunicipales().stream().filter(c -> c.getSiglas().equals(sigla)).count();
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void creaCandidaturasMunicipalesPorConcejo() {
        var oviedo = candidaturas.municipalesDe("Oviedo");
        assertEquals(7, oviedo.size());
        assertEquals(java.util.List.of("PSOE", "PP", "VOX", "IU-CXA", "FORO", "PODEMOS", "AV"),
                oviedo.stream().map(Candidatura::getSiglas).toList());
        assertEquals("Agrupación vecinal de Oviedo", oviedo.get(6).getNombre());
        assertEquals(7, oviedo.get(6).getOrden());
        var allande = candidaturas.municipalesDe("Allande");
        assertEquals(5, allande.size());
        assertEquals("AV", allande.get(4).getSiglas());
        assertTrue(allande.stream().allMatch(c -> c.getEleccion() == Eleccion.MUNICIPAL));
        // Las autonómicas no cambian
        assertTrue(candidaturas.autonomicas().stream().allMatch(c -> c.getConcejo() == null));
    }

    @Test
    void creaLosConcejosConSusConcejales() {
        assertEquals(78, concejos.count());
        var porNombre = concejos.findAll().stream().collect(Collectors.toMap(Concejo::getNombre, Concejo::getConcejales));
        assertEquals(27, porNombre.get("Oviedo"));
        assertEquals(27, porNombre.get("Gijón"));
        assertEquals(5, porNombre.get("Pesoz"));
        // Todo concejo de las mesas tiene su fila en concejo
        assertTrue(porNombre.keySet().containsAll(mesas.findAll().stream().map(Mesa::getConcejo).collect(Collectors.toSet())));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void creaUnApoderadoPorConcejo() throws Exception {
        var a = interventores.findByUsuario("a33044").orElseThrow();
        assertEquals(Perfil.APODERADO, a.getPerfil());
        assertFalse(a.isDebeCambiarPassword());
        assertEquals(java.util.List.of("Oviedo"), a.getConcejos().stream().map(Concejo::getNombre).toList());
        assertEquals(Perfil.INTERVENTOR, interventores.findByUsuario("i0001").orElseThrow().getPerfil());
        assertEquals(Perfil.COORDINACION, interventores.findByUsuario("coordinacion").orElseThrow().getPerfil());
        String token = login("a33044", "clave-de-prueba-1");
        String r = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/mis-mesas")
                        .header("Authorization", token))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(mesas.findAll().stream().filter(m -> m.getConcejo().equals("Oviedo")).count(),
                com.jayway.jsonpath.JsonPath.<java.util.List<Object>>read(r, "$.mesas").size());
    }

    @Test
    void i0001PuedeEntrarYVerSuMesa() throws Exception {
        String token = login("i0001", "clave-de-prueba-1");
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/mis-mesas").header("Authorization", token))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk());
        login("coordinacion", "clave-coordinacion-1");
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void precargaLas18ZonasConSus78ConcejosYUnCoordinadorPorZona() throws Exception {
        assertEquals(18, zonas.count());
        var todos = concejos.todosConZona();
        assertEquals(78, todos.size());
        assertTrue(todos.stream().allMatch(c -> c.getZona() != null), "todos los concejos tienen zona");
        var porZona = todos.stream().collect(Collectors.groupingBy(c -> c.getZona().getCodigo(), Collectors.counting()));
        assertEquals(18, porZona.size());
        assertEquals(11L, porZona.get("JEZ-07")); // Castropol
        assertEquals(1L, porZona.get("JEZ-13"));  // Langreo
        assertEquals("JEZ-10", concejos.findByIne("33044").orElseThrow().getZona().getCodigo());
        assertEquals("JEZ-08", concejos.findByIne("33024").orElseThrow().getZona().getCodigo());

        for (int n = 1; n <= 18; n++) {
            var z = interventores.findByUsuario("z%02d".formatted(n)).orElseThrow();
            assertEquals(Perfil.COORDINADOR_ZONA, z.getPerfil());
            assertTrue(z.isCoordinacion(), "lo que fija bloquea como coordinación");
            assertFalse(z.isDebeCambiarPassword());
            assertEquals(java.util.List.of("JEZ-%02d".formatted(n)), z.getZonas().stream().map(Zona::getCodigo).toList());
        }
        assertTrue(interventores.findByUsuario("z19").isEmpty());

        // z10 (Oviedo) entra con la clave común de prueba y su ámbito es el de su zona
        String z10 = login("z10", "clave-de-prueba-1");
        String panel = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get("/coordinacion/panel")
                        .header("Authorization", z10))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(1, com.jayway.jsonpath.JsonPath.<java.util.List<Object>>read(panel, "$.zonas").size());
        assertEquals(5, com.jayway.jsonpath.JsonPath.<java.util.List<Object>>read(panel, "$.zonas[0].concejos").size());
        assertNull(com.jayway.jsonpath.JsonPath.read(panel, "$.resultados"));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void unaDeCada50MesasQuedaSinInterventorAsignado() {
        var todas = mesas.findAll();
        var asignadas = interventores.findAll().stream().filter(i -> i.getPerfil() == Perfil.INTERVENTOR)
                .flatMap(i -> i.getMesas().stream()).map(Mesa::getCodigo).collect(Collectors.toSet());
        long sinInterventor = todas.stream().filter(m -> !asignadas.contains(m.getCodigo())).count();
        assertEquals(todas.size() / 50, sinInterventor);
        // El usuario i0050 existe (simular.py entra con i0001..iN) pero no tiene mesa
        var i50 = interventores.findByUsuario("i0050").orElseThrow();
        assertTrue(i50.getMesas().isEmpty());
        assertEquals(1, interventores.findByUsuario("i0049").orElseThrow().getMesas().size());
    }
}
