package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.ActaListada;
import es.interventores.servidor.api.Dtos.ActaSalida;
import es.interventores.servidor.dominio.ActaFoto;
import es.interventores.servidor.dominio.Interventor;
import es.interventores.servidor.seguridad.InterventorActual;
import es.interventores.servidor.servicio.ErrorDeDatos;
import es.interventores.servidor.servicio.ServicioActas;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

/** Fotos de las actas de escrutinio: subida (interventor, apoderado, coordinación) y consulta (coordinación). */
@RestController
public class ControladorActas {
    private final ServicioActas actas;
    private final InterventorActual actual;

    public ControladorActas(ServicioActas actas, InterventorActual actual) {
        this.actas = actas;
        this.actual = actual;
    }

    /** multipart/form-data: uuidCliente, mesa, tipo, creadoEnMovil (opcional) y foto. 201, o 200 si ya estaba. */
    @PostMapping(path = "/actas", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ActaSalida> subir(@RequestParam(required = false) String uuidCliente,
                                            @RequestParam(required = false) String mesa,
                                            @RequestParam(required = false) String tipo,
                                            @RequestParam(required = false) String creadoEnMovil,
                                            @RequestPart(name = "foto", required = false) MultipartFile foto,
                                            @AuthenticationPrincipal Jwt token) throws IOException {
        UUID uuid = uuid(uuidCliente);
        if (mesa == null || mesa.isBlank()) throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "Falta el campo 'mesa'.");
        if (foto == null || foto.isEmpty()) throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "Falta el campo 'foto'.");
        Interventor yo = actual.de(token);
        ServicioActas.Resultado r = actas.subir(uuid, mesa.trim(), tipo, fecha(creadoEnMovil), foto.getBytes(), yo);
        ActaFoto f = r.foto();
        ActaSalida salida = new ActaSalida(f.getId(), f.getUuidCliente(), r.mesa(), f.getTipo(), f.getBytes(),
                f.getRecibidaEn());
        return ResponseEntity.status(r.duplicada() ? HttpStatus.OK : HttpStatus.CREATED).body(salida);
    }

    @GetMapping("/coordinacion/actas")
    public List<ActaListada> listar(@RequestParam(required = false) String mesa) {
        return actas.listar(mesa).stream()
                .map(f -> new ActaListada(f.getId(), f.getMesa().getCodigo(), f.getTipo(),
                        f.getInterventor().getUsuario(), f.getInterventor().getNombreCompleto(),
                        f.getInterventor().getPerfil(), f.getBytes(), f.getContentType(), f.getCreadaEnMovil(),
                        f.getRecibidaEn()))
                .toList();
    }

    @GetMapping("/coordinacion/actas/{id}/imagen")
    public ResponseEntity<InputStreamResource> imagen(@PathVariable Long id) {
        ServicioActas.Imagen img = actas.imagen(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(img.contentType()))
                .contentLength(img.bytes())
                .cacheControl(CacheControl.maxAge(java.time.Duration.ofHours(1)).cachePrivate())
                .body(new InputStreamResource(img.datos()));
    }

    private static UUID uuid(String texto) {
        if (texto == null || texto.isBlank()) throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "Falta el campo 'uuidCliente'.");
        try {
            return UUID.fromString(texto.trim());
        } catch (IllegalArgumentException e) {
            throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "El campo 'uuidCliente' no es un UUID válido.");
        }
    }

    private static OffsetDateTime fecha(String texto) {
        if (texto == null || texto.isBlank()) return null;
        try {
            return OffsetDateTime.parse(texto.trim());
        } catch (DateTimeParseException e) {
            throw new ErrorDeDatos(HttpStatus.BAD_REQUEST, "El campo 'creadoEnMovil' no es una fecha ISO válida.");
        }
    }
}
