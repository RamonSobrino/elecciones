package es.interventores.servidor.servicio;

import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Inicio de la jornada ({@code interventores.jornada.inicio}, ISO 8601, opcional): si se configura, solo cuentan
 * como "ha entrado" los accesos desde esa hora (así los logins de pruebas anteriores no pintan de verde la mesa).
 */
@Component
public class JornadaConfig {
    private final OffsetDateTime inicio;

    public JornadaConfig(@Value("${interventores.jornada.inicio:}") String inicio) {
        this.inicio = parsear(inicio);
    }

    static OffsetDateTime parsear(String texto) {
        if (texto == null || texto.isBlank()) return null;
        try {
            return OffsetDateTime.parse(texto.trim());
        } catch (DateTimeParseException e) {
            try {
                return LocalDateTime.parse(texto.trim()).atZone(ZoneId.of("Europe/Madrid")).toOffsetDateTime();
            } catch (DateTimeParseException e2) {
                throw new IllegalStateException("interventores.jornada.inicio no es una fecha ISO 8601: " + texto);
            }
        }
    }

    public OffsetDateTime inicio() { return inicio; }

    /** ¿Cuenta este último acceso como "ya ha entrado en la app"? */
    public boolean haEntrado(OffsetDateTime ultimoAcceso) {
        return ultimoAcceso != null && (inicio == null || !ultimoAcceso.isBefore(inicio));
    }
}
