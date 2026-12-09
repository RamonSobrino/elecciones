package es.interventores.servidor.seguridad;

import es.interventores.servidor.dominio.Interventor;
import java.time.Duration;
import java.time.Instant;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.stereotype.Service;

@Service
public class ServicioTokens {
    private final JwtEncoder encoder;
    private final Duration duracion;

    public ServicioTokens(JwtEncoder encoder, PropiedadesInterventores props) {
        this.encoder = encoder;
        this.duracion = Duration.ofHours(props.jwtHoras());
    }

    /**
     * Con la clave temporal pendiente de cambiar, el token solo sirve para POST /auth/cambiar-password
     * (alcance "cambiar-password"). Tras cambiarla hay que volver a entrar para obtener un token completo.
     */
    private static String scope(Interventor i) {
        if (i.isDebeCambiarPassword()) return ConfiguracionSeguridad.SCOPE_CAMBIAR_PASSWORD;
        // Coordinación central y de zona comparten el scope; la diferencia es el ámbito (AmbitoCoordinacion).
        return i.isCoordinacion() ? "interventor coordinacion" : "interventor";
    }

    public String crear(Interventor interventor) {
        Instant ahora = Instant.now();
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(interventor.getId().toString())
                .issuedAt(ahora)
                .expiresAt(ahora.plus(duracion))
                .claim("scope", scope(interventor))
                .claim("perfil", interventor.getPerfil().name())
                .build();
        JwsHeader cabecera = JwsHeader.with(MacAlgorithm.HS256).build();
        return encoder.encode(JwtEncoderParameters.from(cabecera, claims)).getTokenValue();
    }
}
