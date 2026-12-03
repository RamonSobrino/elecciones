package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Proyección de concejales: D'Hondt con barrera del 5 % de los votos válidos del municipio. */
class ServicioPanelConcejalesTest {
    @SuppressWarnings("unchecked")
    @Test
    void repartoConBarreraDelCincoPorCiento() {
        Map<String, Long> votos = new LinkedHashMap<>();
        votos.put("A", 500L);
        votos.put("B", 300L);
        votos.put("C", 150L);
        votos.put("D", 40L); // 4 % de 1.000 válidos: no llega a la barrera
        Map<String, Object> r = ServicioPanel.repartoConcejales(votos, 10, 21);
        Map<String, Integer> esc = (Map<String, Integer>) r.get("escanos");
        assertEquals(0, esc.get("D"));
        assertEquals(21, esc.values().stream().mapToInt(Integer::intValue).sum());
        assertEquals(1000L, r.get("validos"));
        assertEquals(50L, r.get("votosBarrera"));
        assertEquals(List.of("A", "B", "C"), r.get("superanBarrera"));
        assertEquals(11, esc.get("A"));
        assertEquals(7, esc.get("B"));
        assertEquals(3, esc.get("C"));
        assertNotNull(r.get("ultimoEscano"));
        assertNotNull(r.get("siguiente"));
    }

    @SuppressWarnings("unchecked")
    @Test
    void sinVotosNoHayEscanos() {
        Map<String, Object> r = ServicioPanel.repartoConcejales(Map.of("A", 0L), 0, 9);
        assertEquals(0, ((Map<String, Integer>) r.get("escanos")).get("A"));
        assertNull(r.get("ultimoEscano"));
        assertNull(r.get("siguiente"));
    }
}
