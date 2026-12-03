package es.interventores.servidor.seguridad;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.access.AccessDeniedHandler;
import com.nimbusds.jose.jwk.source.ImmutableSecret;
import java.nio.charset.StandardCharsets;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class ConfiguracionSeguridad {

    public static final String MENSAJE_DEBE_CAMBIAR_PASSWORD = "Debes cambiar la contraseña";
    public static final String ROL_COORDINACION = "SCOPE_coordinacion";
    public static final String ROL_INTERVENTOR = "SCOPE_interventor";
    public static final String SCOPE_CAMBIAR_PASSWORD = "cambiar-password";
    public static final String ROL_CAMBIAR_PASSWORD = "SCOPE_" + SCOPE_CAMBIAR_PASSWORD;

    @Bean
    SecurityFilterChain filtros(HttpSecurity http) throws Exception {
        http
            .cors(org.springframework.security.config.Customizer.withDefaults())
            .csrf(c -> c.disable()) // API sin cookies: el token va en la cabecera
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                // SSE: los reenvíos ASYNC y ERROR de una petición ya autenticada no llevan credenciales.
                .dispatcherTypeMatchers(DispatcherType.ASYNC, DispatcherType.ERROR).permitAll()
                .requestMatchers(HttpMethod.POST, "/auth/login").permitAll()
                .requestMatchers("/salud").permitAll()
                // Con la clave temporal sin cambiar, el token solo sirve para cambiarla.
                .requestMatchers(HttpMethod.POST, "/auth/cambiar-password").hasAnyAuthority(ROL_INTERVENTOR, ROL_CAMBIAR_PASSWORD)
                .requestMatchers("/resultados/**", "/coordinacion/**").hasAuthority(ROL_COORDINACION)
                .anyRequest().hasAuthority(ROL_INTERVENTOR))
            .exceptionHandling(e -> e.accessDeniedHandler(accesoDenegado()))
            .oauth2ResourceServer(o -> o.jwt(j -> {}));
        return http.build();
    }

    /** 403 con el formato JSON de errores de la API; con clave temporal pendiente explica el motivo. */
    private AccessDeniedHandler accesoDenegado() {
        return (request, response, ex) -> {
            Authentication a = SecurityContextHolder.getContext().getAuthentication();
            boolean debeCambiar = a != null && a.getAuthorities().stream()
                    .anyMatch(x -> ROL_CAMBIAR_PASSWORD.equals(x.getAuthority()));
            String mensaje = debeCambiar ? MENSAJE_DEBE_CAMBIAR_PASSWORD : "No tienes permiso para hacer esto.";
            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
            response.setContentType("application/json;charset=UTF-8");
            response.getWriter().write("{\"errores\":[\"" + mensaje + "\"]}");
        };
    }

    private SecretKey clave(PropiedadesInterventores props) {
        return new SecretKeySpec(props.jwtSecreto().getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    @Bean
    JwtEncoder jwtEncoder(PropiedadesInterventores props) {
        return new NimbusJwtEncoder(new ImmutableSecret<>(clave(props)));
    }

    @Bean
    JwtDecoder jwtDecoder(PropiedadesInterventores props) {
        return NimbusJwtDecoder.withSecretKey(clave(props)).macAlgorithm(MacAlgorithm.HS256).build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}
