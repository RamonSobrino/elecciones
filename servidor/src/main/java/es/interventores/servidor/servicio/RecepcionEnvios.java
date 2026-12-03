package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.Interventor;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/**
 * Recibe un envío con reintentos ante choques de envíos simultáneos. No es transaccional:
 * cada intento de guardar abre y cierra su propia transacción.
 */
@Component
public class RecepcionEnvios {
    static final int INTENTOS = 3;
    private final ServicioEnvios servicio;

    public RecepcionEnvios(ServicioEnvios servicio) {
        this.servicio = servicio;
    }

    public ServicioEnvios.Resultado recibir(EnvioEntrada datos, Interventor yo) {
        Optional<ServicioEnvios.Resultado> previo = servicio.yaRecibido(datos, yo);
        if (previo.isPresent()) return previo.get();
        for (int i = 0; i < INTENTOS; i++) {
            try {
                return servicio.guardar(datos, yo);
            } catch (DataIntegrityViolationException e) {
                previo = servicio.yaRecibido(datos, yo);
                if (previo.isPresent()) return previo.get();
            }
        }
        throw new ErrorDeDatos(HttpStatus.SERVICE_UNAVAILABLE, "Servidor ocupado, se reintentará");
    }
}
