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

    @Test
    void detalleDelRepartoCalculadoAMano() {
        // Escaños en orden: A 10000, B 6000, A 5000, A 3333, B 3000, A 2500, C 2400 (último escaño: C).
        // Después del reparto A tendría 10000/5 = 2000 y B 6000/3 = 2000 (empate: gana A, con más votos).
        // A necesita x tal que (10000+x)/5 > 2400, es decir 12001 votos: le faltan 2001.
        Dhondt.Detalle d = Dhondt.detalle(Map.of("A", 10000, "B", 6000, "C", 2400, "D", 400), 0, 7, 3.0);
        assertEquals(Map.of("A", 4, "B", 2, "C", 1, "D", 0), d.escanos());
        assertEquals(18800, d.validos());
        assertEquals(564, d.votosBarrera());
        assertEquals(java.util.List.of("A", "B", "C"), d.superanBarrera().stream().sorted().toList());
        assertEquals("C", d.ultimoEscano().siglas());
        assertEquals(2400.0, d.ultimoEscano().cociente());
        assertEquals("A", d.siguiente().siglas());
        assertEquals(2000.0, d.siguiente().cociente());
        assertEquals(2001, d.siguiente().votosQueFaltan());
    }

    @Test
    void siguienteSaltaLaCandidaturaDelUltimoEscano() {
        // A 100, B 60 con 2 escaños: A 100, B 60 -> último B (60). Siguiente: A 100/2 = 50 (B queda excluida).
        // A necesita (100+x)/2 > 60 -> 121 votos: faltan 21.
        Dhondt.Detalle d = Dhondt.detalle(Map.of("A", 100, "B", 60), 0, 2, 3.0);
        assertEquals("B", d.ultimoEscano().siglas());
        assertEquals("A", d.siguiente().siglas());
        assertEquals(21, d.siguiente().votosQueFaltan());
    }

    @Test
    void detalleSinVotosOSinOtraCandidatura() {
        Dhondt.Detalle vacio = Dhondt.detalle(Map.of("A", 0), 0, 5, 3.0);
        assertNull(vacio.ultimoEscano());
        assertNull(vacio.siguiente());
        Dhondt.Detalle una = Dhondt.detalle(Map.of("A", 1000, "B", 10), 0, 3, 3.0);
        assertEquals("A", una.ultimoEscano().siglas());
        assertNull(una.siguiente());
    }
}
