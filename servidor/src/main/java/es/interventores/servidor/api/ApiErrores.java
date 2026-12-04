package es.interventores.servidor.api;

import es.interventores.servidor.servicio.ErrorDeDatos;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

/** Convierte las excepciones en respuestas JSON con mensajes en español. */
@RestControllerAdvice
public class ApiErrores {

    @ExceptionHandler(ErrorDeDatos.class)
    ResponseEntity<Dtos.Errores> errorDeDatos(ErrorDeDatos e) {
        return ResponseEntity.status(e.getEstado()).body(new Dtos.Errores(e.getErrores()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<Dtos.Errores> validacion(MethodArgumentNotValidException e) {
        List<String> errores = e.getBindingResult().getFieldErrors().stream()
                .map(f -> "Campo '" + f.getField() + "' no válido: " + f.getDefaultMessage() + ".")
                .sorted().toList();
        if (errores.isEmpty()) errores = List.of("Los datos enviados no son válidos.");
        return ResponseEntity.badRequest().body(new Dtos.Errores(errores));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    ResponseEntity<Dtos.Errores> ilegible(HttpMessageNotReadableException e) {
        return ResponseEntity.badRequest()
                .body(new Dtos.Errores(List.of("El cuerpo de la petición no es un JSON válido o tiene valores incorrectos.")));
    }

    /** Foto (o petición multipart) por encima de spring.servlet.multipart.max-file-size / max-request-size. */
    @ExceptionHandler(org.springframework.web.multipart.MaxUploadSizeExceededException.class)
    ResponseEntity<Dtos.Errores> demasiadoGrande(org.springframework.web.multipart.MaxUploadSizeExceededException e) {
        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE)
                .body(new Dtos.Errores(List.of("La foto es demasiado grande (máximo 8 MB).")));
    }

    @ExceptionHandler(ResponseStatusException.class)
    ResponseEntity<Dtos.Errores> estado(ResponseStatusException e) {
        HttpStatusCode codigo = e.getStatusCode();
        String motivo = e.getReason() != null ? e.getReason() : HttpStatus.valueOf(codigo.value()).getReasonPhrase();
        return ResponseEntity.status(codigo).body(new Dtos.Errores(List.of(motivo)));
    }
}
