package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.Interventor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Canal por defecto: se muestra la clave temporal a coordinación (una sola vez, en la respuesta de la API). */
@Configuration
public class CanalPasswordMostrar {
    @Bean
    @ConditionalOnMissingBean(CanalPassword.class)
    CanalPassword canalPassword() {
        return (Interventor usuario, String passwordTemporal) -> passwordTemporal;
    }
}
