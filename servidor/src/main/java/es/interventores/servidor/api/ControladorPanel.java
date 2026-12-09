package es.interventores.servidor.api;

import es.interventores.servidor.servicio.ServicioAmbito;
import es.interventores.servidor.servicio.ServicioEventosPanel;
import es.interventores.servidor.servicio.ServicioPanel;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Panel de coordinación (solo SCOPE_coordinacion, por el prefijo /coordinacion). */
@RestController
public class ControladorPanel {
    private final ServicioPanel panel;
    private final ServicioEventosPanel eventos;
    private final ServicioAmbito ambitos;

    public ControladorPanel(ServicioPanel panel, ServicioEventosPanel eventos, ServicioAmbito ambitos) {
        this.panel = panel;
        this.eventos = eventos;
        this.ambitos = ambitos;
    }

    @GetMapping("/coordinacion/panel")
    public Map<String, Object> panel(@AuthenticationPrincipal Jwt token) {
        return panel.panel(ambitos.de(token));
    }

    @GetMapping(path = "/coordinacion/panel/eventos", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter eventos(@AuthenticationPrincipal Jwt token) {
        ambitos.de(token); // 401 si el usuario ya no está activo; la versión anunciada es la misma para todos los ámbitos
        return eventos.suscribir();
    }
}
