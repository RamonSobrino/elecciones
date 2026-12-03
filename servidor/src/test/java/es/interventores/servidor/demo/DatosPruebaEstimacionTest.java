package es.interventores.servidor.demo;

import static org.junit.jupiter.api.Assertions.*;

import java.util.HashSet;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

/** Ruta de respaldo: mesas estimadas desde las secciones censales cuando no hay fichero de mesas oficiales. */
class DatosPruebaEstimacionTest {
    @Test
    void estimaLasMesasDesdeLasSecciones() {
        var mesas = DatosPrueba.leerMesas(new ClassPathResource("prueba/no-existe.csv"),
                new ClassPathResource("prueba/secciones-asturias-2023.csv"));
        assertEquals(1456, mesas.size());
        assertEquals(mesas.size(), new HashSet<>(mesas.stream()
                .map(m -> m.ine() + m.distrito() + m.seccion() + m.mesa()).toList()).size());
        var a = mesas.stream().filter(m -> m.ine().equals("33044") && m.distrito().equals("01")
                && m.seccion().equals("001") && m.mesa().equals("A")).findFirst().orElseThrow();
        assertEquals(465, a.censo());
        assertNull(a.local());
    }

    @Test
    void leeLasMesasOficiales() {
        var mesas = DatosPrueba.leerMesas(new ClassPathResource("prueba/mesas-asturias.csv"),
                new ClassPathResource("prueba/secciones-asturias-2023.csv"));
        assertEquals(1443, mesas.size());
        assertEquals("EDIFICIO ESCOLAR DE BERDUCEDO", mesas.get(1).local());
    }
}
