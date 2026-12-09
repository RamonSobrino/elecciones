package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import java.time.OffsetDateTime;
import org.junit.jupiter.api.Test;

/** Reglas del semáforo de cobertura y del inicio de jornada. */
class CoberturaTest {

    @Test
    void rojoSinInterventorNiApoderado() {
        assertEquals(Cobertura.ROJO, Cobertura.clasificar(false, 0, 0, false).cobertura());
    }

    @Test
    void ambarSoloApoderadoOInterventorQueNoHaEntrado() {
        assertEquals(Cobertura.AMBAR, Cobertura.clasificar(false, 0, 0, true).cobertura());
        assertEquals(Cobertura.AMBAR, Cobertura.clasificar(false, 1, 0, false).cobertura());
        // Interventor asignado sin entrar pesa más que el apoderado: sigue ámbar
        assertEquals(Cobertura.AMBAR, Cobertura.clasificar(false, 2, 0, true).cobertura());
    }

    @Test
    void verdeConInterventorQueHaEntradoOConstitucionConfirmada() {
        assertEquals(Cobertura.VERDE, Cobertura.clasificar(false, 2, 1, false).cobertura());
        assertEquals(Cobertura.VERDE, Cobertura.clasificar(true, 0, 0, false).cobertura());
        assertEquals(Cobertura.VERDE, Cobertura.clasificar(true, 1, 0, true).cobertura());
    }

    @Test
    void elInicioDeJornadaDescartaAccesosAnteriores() {
        JornadaConfig sin = new JornadaConfig("");
        assertNull(sin.inicio());
        assertFalse(sin.haEntrado(null));
        assertTrue(sin.haEntrado(OffsetDateTime.parse("2020-01-01T00:00:00Z")));

        JornadaConfig con = new JornadaConfig("2026-12-09T07:00:00+01:00");
        assertFalse(con.haEntrado(OffsetDateTime.parse("2026-12-08T20:00:00+01:00")), "login de un día antes");
        assertFalse(con.haEntrado(null));
        assertTrue(con.haEntrado(OffsetDateTime.parse("2026-12-09T07:00:00+01:00")));
        assertTrue(con.haEntrado(OffsetDateTime.parse("2026-12-09T08:15:00+01:00")));

        // Sin zona horaria se interpreta en hora de Madrid
        assertEquals(OffsetDateTime.parse("2026-12-09T07:00:00+01:00").toInstant(),
                new JornadaConfig("2026-12-09T07:00:00").inicio().toInstant());
        assertThrows(IllegalStateException.class, () -> new JornadaConfig("mañana"));
    }
}
