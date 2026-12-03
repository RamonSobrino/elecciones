package es.interventores.servidor.seguridad;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * CORS mínimo, solo para servir la app móvil desde un navegador (la app Android empaquetada no lo necesita).
 * Los orígenes permitidos se indican en la propiedad {@code interventores.cors-origenes}
 * (variable CORS_ORIGENES, separados por comas). Sin valor, no se permite ningún origen.
 */
@Configuration
public class ConfiguracionCors {

    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${interventores.cors-origenes:}") List<String> origenes) {
        CorsConfiguration c = new CorsConfiguration();
        List<String> permitidos = origenes.stream().map(String::trim).filter(o -> !o.isEmpty()).toList();
        if (!permitidos.isEmpty()) {
            c.setAllowedOrigins(permitidos);
            c.setAllowedMethods(List.of("GET", "POST", "PUT", "OPTIONS"));
            c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
            c.setMaxAge(3600L);
        }
        UrlBasedCorsConfigurationSource fuente = new UrlBasedCorsConfigurationSource();
        fuente.registerCorsConfiguration("/**", c);
        return fuente;
    }
}
