package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.ConstitucionEntrada;
import es.interventores.servidor.dominio.*;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Objects;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Constitución de la mesa: un dato síncrono por mesa (sin Kafka). Nunca se modifica ni borra: vale la última recibida.
 * Permisos como los de un envío; si la vigente es de coordinación, el interventor recibe 409.
 */
@Service
public class ServicioConstitucion {
    public static final DateTimeFormatter HORA = DateTimeFormatter.ofPattern("HH:mm");

    private final ConstitucionMesaRepository constituciones;
    private final MesaRepository mesas;
    private final InterventorRepository interventores;
    private final ServicioEnvios envios;

    public ServicioConstitucion(ConstitucionMesaRepository constituciones, MesaRepository mesas,
                                InterventorRepository interventores, ServicioEnvios envios) {
        this.constituciones = constituciones;
        this.mesas = mesas;
        this.interventores = interventores;
        this.envios = envios;
    }

    public record Resultado(ConstitucionMesa constitucion, String mesa, boolean duplicada) {}

    /** No es transaccional: un choque de uuid simultáneo se resuelve volviendo a leer. */
    public Resultado registrar(ConstitucionEntrada e, Interventor yo) {
        Mesa mesa = mesas.findByCodigo(e.mesa())
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + e.mesa() + " no existe."));
        envios.comprobarPermiso(yo, mesa);

        LocalTime hora = hora(e.hora());
        if (e.constituida() && hora == null) {
            throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "Si la mesa se ha constituido hay que indicar la hora (HH:mm).");
        }
        String observaciones = e.observaciones() == null || e.observaciones().isBlank() ? null : e.observaciones().trim();

        var previa = constituciones.findByUuidCliente(e.uuidCliente());
        if (previa.isPresent()) return duplicada(previa.get(), mesa, yo, e.constituida(), hora, observaciones);

        if (!yo.isCoordinacion() && constituciones.vigente(mesa.getId()).map(ConstitucionMesa::isCoordinacion).orElse(false)) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, ServicioEnvios.MENSAJE_FIJADO_POR_COORDINACION);
        }
        ConstitucionMesa nueva = new ConstitucionMesa(e.uuidCliente(), mesa, interventores.getReferenceById(yo.getId()),
                e.constituida(), hora, observaciones, yo.isCoordinacion(), e.creadoEnMovil(), OffsetDateTime.now());
        try {
            return new Resultado(constituciones.saveAndFlush(nueva), mesa.getCodigo(), false);
        } catch (DataIntegrityViolationException ex) {
            return duplicada(constituciones.findByUuidCliente(e.uuidCliente()).orElseThrow(() -> ex), mesa, yo,
                    e.constituida(), hora, observaciones);
        }
    }

    private Resultado duplicada(ConstitucionMesa previa, Mesa mesa, Interventor yo, boolean constituida, LocalTime hora,
                                String observaciones) {
        boolean mismo = previa.getMesa().getId().equals(mesa.getId())
                && previa.getInterventor().getId().equals(yo.getId())
                && previa.isConstituida() == constituida
                && Objects.equals(previa.getHora(), hora)
                && Objects.equals(previa.getObservaciones(), observaciones);
        if (!mismo) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de constitución ya se usó para otros datos.");
        }
        return new Resultado(previa, mesa.getCodigo(), true);
    }

    /** "HH:mm" (también se admite "HH:mm:ss"); vacío = null; otra cosa = 400. */
    static LocalTime hora(String texto) {
        if (texto == null || texto.isBlank()) return null;
        try {
            return LocalTime.parse(texto.trim()).withSecond(0).withNano(0);
        } catch (DateTimeParseException ex) {
            throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "La hora debe tener el formato HH:mm.");
        }
    }
}
