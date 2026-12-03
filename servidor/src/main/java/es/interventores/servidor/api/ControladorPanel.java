package es.interventores.servidor.api;

import es.interventores.servidor.servicio.ServicioEventosPanel;
import es.interventores.servidor.servicio.ServicioPanel;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/** Panel de coordinación (solo SCOPE_coordinacion, por el prefijo /coordinacion). */
@RestController
public class ControladorPanel {
    private final ServicioPanel panel;
    private final ServicioEventosPanel eventos;

    public ControladorPanel(ServicioPanel panel, ServicioEventosPanel eventos) {
        this.panel = panel;
        this.eventos = eventos;
    }

    @GetMapping("/coordinacion/panel")
    public Map<String, Object> panel() {
        return panel.panel();
    }

    @GetMapping(path = "/coordinacion/panel/eventos", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter eventos() {
        return eventos.suscribir();
    }
}
