package es.interventores.servidor.api;

import es.interventores.servidor.dominio.Perfil;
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

    public record LoginSalida(String token, String nombre, boolean coordinacion, Perfil perfil,
                              boolean debeCambiarPassword) {}

    public record CambiarPasswordEntrada(@NotBlank String actual, @NotBlank @Size(min = 8, max = 100) String nueva) {}

    public record ConcejoRef(String ine, String nombre) {}

    public record MesaSalida(String codigo, String concejo, String circunscripcion, String colegio, int censo,
                            String localidad, String direccion, List<CandidaturaSalida> candidaturasMunicipales,
                            List<String> bloqueados, Map<String, DatoCoordinacion> datosCoordinacion,
                            Map<String, Integer> actas) {}

    /** Valores que puso coordinación para un tipo de una mesa (la app los muestra en solo lectura). */
    public record DatoCoordinacion(int votantes, Integer votosBlancos, Integer votosNulos,
                                   Map<String, Integer> votosCandidaturas) {}

    public record CandidaturaSalida(String siglas, String nombre, int orden) {}

    /** {@code perfil} y {@code concejos} (los del apoderado; vacío para los demás perfiles) van en la raíz. */
    public record MisMesasSalida(Perfil perfil, List<ConcejoRef> concejos, List<MesaSalida> mesas,
                                 List<CandidaturaSalida> candidaturas) {}

    // ---- Gestión de usuarios (solo coordinación) ----

    public record MesaRef(String codigo, String concejo, String colegio, String localidad) {}

    public record Usuario(Long id, String usuario, Perfil perfil, String nombre, String apellidos, String dni,
                          String telefono, String email, String notas, boolean activo, boolean debeCambiarPassword,
                          List<MesaRef> mesas, MesaRef mesa, List<ConcejoRef> concejos) {}

    public record PaginaUsuarios(List<Usuario> contenido, long total) {}

    public record UsuarioNuevo(
            @NotBlank @Pattern(regexp = "[a-z0-9._-]{3,64}", message = "solo minúsculas, cifras, punto, guion y guion bajo (3 a 64)") String usuario,
            @NotNull Perfil perfil,
            @NotBlank @Size(max = 200) String nombre,
            @Size(max = 200) String apellidos,
            @Size(max = 20) String dni,
            @Size(max = 20) String telefono,
            @Size(max = 200) @Email String email,
            @Size(max = 500) String notas) {}

    public record UsuarioModificado(
            @NotBlank @Size(max = 200) String nombre,
            @Size(max = 200) String apellidos,
            @Size(max = 20) String dni,
            @Size(max = 20) String telefono,
            @Size(max = 200) @Email String email,
            @Size(max = 500) String notas,
            @NotNull Boolean activo) {}

    public record UsuarioCreado(Usuario usuario, String passwordTemporal) {}

    public record PasswordTemporal(String passwordTemporal) {}

    public record MesasEntrada(@NotNull List<@NotBlank String> mesas) {}

    public record MesaEntrada(String mesa) {}

    public record ConcejosEntrada(@NotNull List<@NotBlank String> concejos) {}

    public record ConcejoResumen(String ine, String nombre, String circunscripcion, long mesas) {}

    public record UsuarioRef(Long id, String usuario, String nombre, String apellidos) {}

    public record MesaConAsignacion(String codigo, String concejo, String colegio, String localidad,
                                    List<UsuarioRef> asignadoA) {}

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

    /** Respuesta de POST /actas (201, o 200 si el uuidCliente ya estaba guardado). */
    public record ActaSalida(Long id, UUID uuidCliente, String mesa, TipoEnvio tipo, int bytes,
                             OffsetDateTime recibidaEn) {}

    /** Fila de GET /coordinacion/actas. */
    public record ActaListada(Long id, String mesa, TipoEnvio tipo, String usuario, String nombre, Perfil perfil,
                              int bytes, String contentType, OffsetDateTime creadaEnMovil,
                              OffsetDateTime recibidaEn) {}

    public record Errores(List<String> errores) {}
}
