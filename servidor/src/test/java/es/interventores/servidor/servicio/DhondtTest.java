package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Map;
import org.junit.jupiter.api.Test;

class DhondtTest {

    @Test
    void repartoConocidoConBarrera() {
        // Votos válidos: 10000 + 6000 + 2400 + 400 = 18800. D tiene un 2,1 %: queda fuera.
        // Cocientes ordenados: A 10000, B 6000, A 5000, A 3333, B 3000, A 2500, C 2400 -> 7 escaños.
        Map<String, Integer> r = Dhondt.repartir(
                Map.of("A", 10000, "B", 6000, "C", 2400, "D", 400), 0, 7, 3.0);
        assertEquals(Map.of("A", 4, "B", 2, "C", 1, "D", 0), r);
    }

    @Test
    void candidaturaBajoLaBarreraNoRecibeEscano() {
        // D tiene 270 de 9270 votos válidos (2,9 %). Sin barrera ganaría escaños con 100 por repartir.
        Map<String, Integer> votos = Map.of("A", 6000, "B", 3000, "D", 270);
        assertTrue(Dhondt.repartir(votos, 0, 100, 0.0).get("D") > 0);
        Map<String, Integer> r = Dhondt.repartir(votos, 0, 100, 3.0);
        assertEquals(0, r.get("D"));
        assertEquals(100, r.get("A") + r.get("B"));
    }

    @Test
    void losBlancosCuentanParaLaBarrera() {
        // 300 de 10000 válidos (con 700 blancos) = 3 % exacto: entra. Con 701 blancos baja de 3 %.
        Map<String, Integer> votos = Map.of("A", 9000, "D", 300);
        assertEquals(1, Dhondt.repartir(votos, 700, 40, 3.0).get("D").compareTo(0));
        assertEquals(0, Dhondt.repartir(votos, 800, 40, 3.0).get("D"));
    }

    @Test
    void sinVotosNoHayReparto() {
        assertEquals(Map.of("A", 0), Dhondt.repartir(Map.of("A", 0), 0, 5, 3.0));
    }
}
