package es.interventores.servidor.servicio;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

/**
 * Avisos en directo al panel (Server-Sent Events). Cada segundo mira la versión del último panel
 * calculado (el cálculo en segundo plano lo hace {@link ServicioPanel}) y, si cambió, envía la nueva versión a todos
 * los clientes conectados: así nadie pide un panel más viejo que la versión anunciada. Mirar la base de datos (y no
 * un evento en memoria) hace que funcione igual con varias instancias.
 */
@Service
public class ServicioEventosPanel {
    private static final Logger log = LoggerFactory.getLogger(ServicioEventosPanel.class);
    static final long TIMEOUT_MS = 60 * 60 * 1000L;
    static final long PING_CADA_MS = 20_000L;

    private final ServicioPanel panel;
    private final List<SseEmitter> emisores = new CopyOnWriteArrayList<>();
    private long ultimaVersion = -1;
    private long ultimoEnvio = System.currentTimeMillis();

    public ServicioEventosPanel(ServicioPanel panel) {
        this.panel = panel;
    }

    /** Abre un flujo nuevo: envía enseguida la versión actual. */
    public SseEmitter suscribir() {
        SseEmitter emisor = new SseEmitter(TIMEOUT_MS);
        emisor.onCompletion(() -> emisores.remove(emisor));
        emisor.onTimeout(() -> emisores.remove(emisor));
        emisor.onError(e -> emisores.remove(emisor));
        emisores.add(emisor);
        enviar(emisor, SseEmitter.event().name("version").data("{\"version\":" + panel.versionCalculada() + "}"));
        return emisor;
    }

    int conectados() {
        return emisores.size();
    }

    @Scheduled(fixedDelay = 1000)
    public void vigilar() {
        if (emisores.isEmpty()) return;
        try {
            long version = panel.versionCalculada();
            long ahora = System.currentTimeMillis();
            boolean cambio;
            synchronized (this) {
                cambio = version != ultimaVersion;
                ultimaVersion = version;
            }
            if (cambio) {
                for (SseEmitter e : emisores) {
                    enviar(e, SseEmitter.event().name("version").data("{\"version\":" + version + "}"));
                }
                ultimoEnvio = ahora;
            } else if (ahora - ultimoEnvio >= PING_CADA_MS) {
                for (SseEmitter e : emisores) enviar(e, SseEmitter.event().comment("ping"));
                ultimoEnvio = ahora;
            }
        } catch (RuntimeException e) {
            log.warn("No se pudo comprobar la versión del panel: {}", e.toString());
        }
    }

    private void enviar(SseEmitter emisor, SseEmitter.SseEventBuilder evento) {
        try {
            synchronized (emisor) {
                emisor.send(evento);
            }
        } catch (IOException | IllegalStateException e) {
            emisores.remove(emisor);
            try {
                emisor.completeWithError(e);
            } catch (RuntimeException ignorada) {
                // ya cerrado
            }
        }
    }
}
