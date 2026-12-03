package es.interventores.servidor.seguridad;

import es.interventores.servidor.dominio.Interventor;
import es.interventores.servidor.dominio.InterventorRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

/** Recupera el interventor del token y comprueba que sigue activo (coordinación puede darlo de baja al momento). */
@Component
public class InterventorActual {
    private final InterventorRepository interventores;

    public InterventorActual(InterventorRepository interventores) {
        this.interventores = interventores;
    }

    public Interventor de(Jwt token) {
        return interventores.findById(Long.valueOf(token.getSubject()))
                .filter(Interventor::isActivo)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario dado de baja"));
    }
}
