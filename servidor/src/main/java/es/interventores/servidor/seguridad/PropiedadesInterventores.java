package es.interventores.servidor.seguridad;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("interventores")
public record PropiedadesInterventores(String jwtSecreto, int jwtHoras, boolean datosDemo) {
    public PropiedadesInterventores {
        if (jwtSecreto == null || jwtSecreto.length() < 32) {
            throw new IllegalStateException("Falta interventores.jwt-secreto (variable JWT_SECRETO) de al menos 32 caracteres");
        }
        if (jwtHoras <= 0) jwtHoras = 20;
    }
}
