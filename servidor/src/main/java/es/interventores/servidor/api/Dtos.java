package es.interventores.servidor.api;

import es.interventores.servidor.dominio.TipoEnvio;
import jakarta.validation.constraints.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Formato de los datos que entran y salen de la API. */
public final class Dtos {
    private Dtos() {}

    public record LoginEntrada(@NotBlank String usuario, @NotBlank String password) {}

    public record LoginSalida(String token, String nombre, boolean coordinacion) {}

    public record MesaSalida(String codigo, String concejo, String circunscripcion, String colegio, int censo,
                            String localidad, String direccion, List<CandidaturaSalida> candidaturasMunicipales,
                            List<String> bloqueados, Map<String, DatoCoordinacion> datosCoordinacion) {}

    /** Valores que puso coordinación para un tipo de una mesa (la app los muestra en solo lectura). */
    public record DatoCoordinacion(int votantes, Integer votosBlancos, Integer votosNulos,
                                   Map<String, Integer> votosCandidaturas) {}

    public record CandidaturaSalida(String siglas, String nombre, int orden) {}

    public record MisMesasSalida(List<MesaSalida> mesas, List<CandidaturaSalida> candidaturas) {}

    public record EnvioEntrada(
            @NotNull UUID uuidCliente,
            @NotBlank String mesa,
            @NotNull TipoEnvio tipo,
            @NotNull @PositiveOrZero Integer votantes,
            @PositiveOrZero Integer votosBlancos,
            @PositiveOrZero Integer votosNulos,
            Map<String, Integer> votosCandidaturas,
            @Size(max = 1000) String observaciones,
            @NotNull OffsetDateTime creadoEnMovil) {}

    /** {@code duplicado = true} si el envío ya había llegado antes (reintento del móvil). */
    public record EnvioSalida(UUID uuidCliente, String mesa, TipoEnvio tipo, int version,
                              OffsetDateTime recibidoEn, boolean duplicado) {}

    /** Respuesta 202 de POST /envios: el envío está en la cola y aún no guardado. */
    public record EnvioAceptado(UUID uuidCliente, String estado) {}

    /** Respuesta de GET /envios/{uuid}/estado. */
    public record EstadoSalida(UUID uuidCliente, String estado, String motivo, Integer version,
                               OffsetDateTime actualizadoEn) {}

    public record Errores(List<String> errores) {}
}
