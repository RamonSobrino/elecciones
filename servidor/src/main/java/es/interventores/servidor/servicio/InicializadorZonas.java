package es.interventores.servidor.servicio;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Precarga las zonas (Juntas Electorales de Zona) al arrancar, después de que {@code DatosDemo} y
 * {@code DatosPrueba} hayan creado los concejos. Se desactiva con {@code interventores.zonas.precargar=false}.
 */
@Order(3)
@Component
public class InicializadorZonas implements ApplicationRunner {
    private final ServicioZonas zonas;
    private final boolean precargar;

    public InicializadorZonas(ServicioZonas zonas, @Value("${interventores.zonas.precargar:true}") boolean precargar) {
        this.zonas = zonas;
        this.precargar = precargar;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (precargar) zonas.inicializar();
    }
}
