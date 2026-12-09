package es.interventores.servidor.api;

import es.interventores.servidor.dominio.Perfil;
import es.interventores.servidor.dominio.TipoDocumento;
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

    /** {@code zonas}: las del coordinador de zona (vacío para los demás perfiles). */
    public record LoginSalida(String token, String nombre, boolean coordinacion, Perfil perfil,
                              boolean debeCambiarPassword, List<ZonaRef> zonas) {}

    public record ZonaRef(Long id, String nombre) {}

    public record CambiarPasswordEntrada(@NotBlank String actual, @NotBlank @Size(min = 8, max = 100) String nueva) {}

    public record ConcejoRef(String ine, String nombre) {}

    public record MesaSalida(String codigo, String concejo, String circunscripcion, String colegio, int censo,
                            String localidad, String direccion, List<CandidaturaSalida> candidaturasMunicipales,
                            List<String> bloqueados, Map<String, DatoCoordinacion> datosCoordinacion,
                            Map<String, Integer> actas, ConstitucionSalida constitucion) {}

    /** Constitución vigente de una mesa en {@code /mis-mesas} ({@code hora} "HH:mm" o null). */
    public record ConstitucionSalida(boolean constituida, String hora, String observaciones, boolean deCoordinacion) {}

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
                          List<MesaRef> mesas, MesaRef mesa, List<ConcejoRef> concejos, List<ZonaRef> zonas) {}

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

    public record ZonasEntrada(@NotNull List<@NotNull Long> zonas) {}

    /** {@code id} y {@code zonaId} (null si no tiene zona) sirven para mover concejos entre zonas. */
    public record ConcejoResumen(Long id, String ine, String nombre, String circunscripcion, long mesas, Long zonaId) {}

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

    /** Respuesta de POST /actas y POST /documentos (201, o 200 si el uuidCliente ya estaba guardado). */
    public record ActaSalida(Long id, UUID uuidCliente, String mesa, TipoDocumento tipo, int bytes,
                             OffsetDateTime recibidaEn, UUID incidencia, String descripcion) {}

    /** Fila de GET /coordinacion/actas. */
    public record ActaListada(Long id, String mesa, TipoDocumento tipo, String usuario, String nombre, Perfil perfil,
                              int bytes, String contentType, OffsetDateTime creadaEnMovil,
                              OffsetDateTime recibidaEn) {}

    /** Elemento de GET /coordinacion/documentos. */
    public record DocumentoListado(Long id, String mesa, String concejo, String zona, Long zonaId,
                                   TipoDocumento tipo, String usuario, String nombre, Perfil perfil, int bytes,
                                   String contentType, String descripcion, UUID incidencia,
                                   OffsetDateTime recibidaEn) {}

    public record PaginaDocumentos(long total, List<DocumentoListado> elementos) {}

    // ---- Zonas ----

    public record ZonaConcejo(Long id, String ine, String nombre) {}

    public record ZonaCoordinador(Long id, String usuario, String nombre) {}

    public record ZonaSalida(Long id, String codigo, String nombre, int orden, List<ZonaConcejo> concejos,
                             List<ZonaCoordinador> coordinadores, long mesas) {}

    public record ZonaNueva(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9._-]{1,30}", message = "letras, cifras, punto, guion y guion bajo (hasta 30)") String codigo,
            @NotBlank @Size(max = 100) String nombre) {}

    public record ZonaEdicion(@NotBlank @Size(max = 100) String nombre, Integer orden) {}

    public record ZonaConcejosEntrada(@NotNull List<@NotNull Long> concejos) {}

    // ---- Constitución ----

    /** {@code hora} en formato HH:mm (obligatoria si {@code constituida} es verdadera). */
    public record ConstitucionEntrada(@NotNull UUID uuidCliente, @NotBlank String mesa, @NotNull Boolean constituida,
                                      String hora, @Size(max = 500) String observaciones,
                                      OffsetDateTime creadoEnMovil) {}

    public record ConstitucionRespuesta(UUID uuidCliente, String mesa, boolean constituida, String hora,
                                        String observaciones, boolean deCoordinacion, OffsetDateTime recibidaEn) {}

    // ---- Incidencias ----

    /** {@code categoria} y {@code gravedad} van como texto: un valor no válido da 422 (no 400). */
    public record IncidenciaEntrada(@NotNull UUID uuidCliente, @NotBlank String mesa, String categoria,
                                    String gravedad, String descripcion, OffsetDateTime creadoEnMovil) {}

    public record IncidenciaRespuesta(Long id, UUID uuidCliente, String mesa, String categoria, String gravedad,
                                      String descripcion, String estado, OffsetDateTime recibidaEn) {}

    /** Incidencia propia con la última nota de coordinación (la respuesta que ve el interventor). */
    public record MiIncidencia(Long id, UUID uuidCliente, String mesa, String categoria, String gravedad,
                               String descripcion, String estado, String nota, OffsetDateTime recibidaEn,
                               OffsetDateTime actualizadaEn, int fotos) {}

    public record HistorialIncidencia(String estado, String nota, String usuario, String nombre, OffsetDateTime en) {}

    public record IncidenciaListada(Long id, UUID uuidCliente, String mesa, String concejo, String zona, Long zonaId,
                                    String categoria, String gravedad, String descripcion, String estado,
                                    String usuario, String nombre, String telefono, OffsetDateTime recibidaEn,
                                    OffsetDateTime actualizadaEn, int fotos, List<HistorialIncidencia> historial) {}

    public record IncidenciaCambio(@NotBlank String estado, @Size(max = 500) String nota) {}

    // ---- Cobertura ----

    public record PersonaContacto(String usuario, String nombre, String telefono, OffsetDateTime ultimoAcceso,
                                  boolean haEntrado) {}

    public record MesaCobertura(String mesa, String concejo, String zona, String colegio, String localidad,
                                String estado, String motivo, List<PersonaContacto> interventores,
                                List<PersonaContacto> apoderados) {}

    public record Errores(List<String> errores) {}
}
