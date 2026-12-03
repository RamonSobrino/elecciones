package es.interventores.servidor.servicio;

import java.util.List;
import org.springframework.http.HttpStatus;

/** Error que se devuelve al móvil con mensajes en español para enseñárselos al interventor. */
public class ErrorDeDatos extends RuntimeException {
    private final HttpStatus estado;
    private final List<String> errores;

    public ErrorDeDatos(HttpStatus estado, List<String> errores) {
        super(String.join(" ", errores));
        this.estado = estado;
        this.errores = errores;
    }

    public ErrorDeDatos(HttpStatus estado, String error) {
        this(estado, List.of(error));
    }

    public HttpStatus getEstado() { return estado; }
    public List<String> getErrores() { return errores; }
}
