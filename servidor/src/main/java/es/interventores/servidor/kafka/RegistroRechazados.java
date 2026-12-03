package es.interventores.servidor.kafka;

import es.interventores.servidor.kafka.Mensajes.EnvioEnCola;
import es.interventores.servidor.servicio.ServicioEstados;
import java.nio.charset.StandardCharsets;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.common.header.Header;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.kafka.support.KafkaHeaders;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/** Anota en envio_estado (RECHAZADO + motivo) cada mensaje que llega a envios.rechazados. */
@Component
public class RegistroRechazados {
    private static final Logger log = LoggerFactory.getLogger(RegistroRechazados.class);

    private final ServicioEstados estados;
    private final JsonMapper json;

    public RegistroRechazados(ServicioEstados estados, JsonMapper json) {
        this.estados = estados;
        this.json = json;
    }

    @KafkaListener(topics = Temas.RECHAZADOS, groupId = "registro-rechazados")
    public void registrar(ConsumerRecord<String, String> registro, Acknowledgment ack) {
        String motivo = cabecera(registro, KafkaHeaders.EXCEPTION_MESSAGE);
        if (motivo == null) motivo = "No se pudo guardar el envío.";
        else motivo = motivo.replaceFirst("^Listener failed; ", "");
        try {
            EnvioEnCola m = json.readValue(registro.value(), EnvioEnCola.class);
            estados.marcarRechazado(m.envio(), m.interventorId(), motivo);
        } catch (JacksonException e) {
            // Sin uuid no hay estado que actualizar; el mensaje queda en el topic para revisarlo.
            log.warn("Mensaje rechazado ilegible (offset {}): {}", registro.offset(), motivo);
        }
        ack.acknowledge();
    }

    private static String cabecera(ConsumerRecord<?, ?> registro, String nombre) {
        Header h = registro.headers().lastHeader(nombre);
        return h == null ? null : new String(h.value(), StandardCharsets.UTF_8);
    }
}
