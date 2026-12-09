package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** El CSV de las Juntas Electorales de Zona cubre los 78 concejos, sin repetir ninguno, en 18 zonas. */
class CatalogoZonasTest {

    @Test
    void salenLos78ConcejosEn18ZonasSinDuplicados() throws Exception {
        List<CatalogoZonas.Fila> filas = CatalogoZonas.leer();
        assertEquals(78, filas.size());
        Set<String> ines = new HashSet<>();
        filas.forEach(f -> assertTrue(ines.add(f.ine()), "concejo repetido: " + f.ine()));
        Set<String> zonas = new LinkedHashSet<>();
        filas.forEach(f -> zonas.add(f.codigo()));
        assertEquals(18, zonas.size());

        // Todos los INE existen en el CSV de concejos de prueba y no falta ninguno
        Set<String> conocidos = new HashSet<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(
                new ClassPathResource("prueba/concejos-asturias.csv").getInputStream(), StandardCharsets.UTF_8))) {
            r.readLine();
            String l;
            while ((l = r.readLine()) != null) if (!l.isBlank()) conocidos.add(l.split(";")[0]);
        }
        assertEquals(conocidos, ines);
    }

    @Test
    void zonasConocidas() {
        List<CatalogoZonas.Fila> filas = CatalogoZonas.leer();
        // Concejo -> zona de las variantes de nombre más delicadas
        assertEquals("JEZ-05", zonaDe(filas, "33078")); // Yernes y Tameza -> Grado
        assertEquals("JEZ-04", zonaDe(filas, "33020")); // Corvera de Asturias -> Avilés
        assertEquals("JEZ-12", zonaDe(filas, "33037")); // Mieres
        assertEquals("JEZ-10", zonaDe(filas, "33054")); // Las Regueras -> Oviedo
        assertEquals("JEZ-07", zonaDe(filas, "33023")); // El Franco -> Castropol
        assertEquals("JEZ-10", zonaDe(filas, "33044")); // Oviedo
        assertEquals("JEZ-08", zonaDe(filas, "33024")); // Gijón
        assertEquals("JEZ-15", zonaDe(filas, "33034")); // Valdés (Luarca)
        assertEquals("JEZ-13", zonaDe(filas, "33031")); // Langreo (zona de un solo concejo)
        // El orden de la zona es su posición en el fichero (1..18) y coincide con el número del código
        filas.forEach(f -> assertEquals(Integer.parseInt(f.codigo().substring(4)), f.orden()));
    }

    @Test
    void ficheroInexistenteDaListaVacia() {
        assertTrue(CatalogoZonas.leer(new ClassPathResource("zonas/no-existe.csv")).isEmpty());
    }

    private static String zonaDe(List<CatalogoZonas.Fila> filas, String ine) {
        return filas.stream().filter(f -> f.ine().equals(ine)).findFirst().orElseThrow().codigo();
    }
}
