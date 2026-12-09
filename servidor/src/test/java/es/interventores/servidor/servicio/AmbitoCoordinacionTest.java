package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import java.util.Set;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

class AmbitoCoordinacionTest {

    @Test
    void centralLoPermiteTodo() {
        AmbitoCoordinacion a = AmbitoCoordinacion.central();
        assertTrue(a.permiteConcejo("Cualquiera"));
        assertTrue(a.permiteZona(99L));
        assertDoesNotThrow(a::exigirCentral);
        assertEquals("*", a.clave());
    }

    @Test
    void unaZonaSoloPermiteSusConcejos() {
        AmbitoCoordinacion a = new AmbitoCoordinacion(false, Set.of(10L), Set.of(1L, 2L), Set.of("Oviedo", "Llanera"));
        assertTrue(a.permiteConcejo("Oviedo"));
        assertFalse(a.permiteConcejo("Gijón"));
        assertTrue(a.permiteConcejoId(2L));
        assertFalse(a.permiteConcejoId(3L));
        assertTrue(a.permiteZona(10L));
        assertFalse(a.permiteZona(11L));
        ErrorDeDatos e = assertThrows(ErrorDeDatos.class, () -> a.exigirConcejo("Gijón"));
        assertEquals(HttpStatus.FORBIDDEN, e.getEstado());
        assertEquals("Fuera de tu zona", e.getMessage());
        assertEquals(HttpStatus.FORBIDDEN, assertThrows(ErrorDeDatos.class, a::exigirCentral).getEstado());
    }

    @Test
    void sinZonasNoVeNada() {
        AmbitoCoordinacion a = AmbitoCoordinacion.vacio();
        assertFalse(a.permiteConcejo("Oviedo"));
        assertFalse(a.todas());
    }
}
