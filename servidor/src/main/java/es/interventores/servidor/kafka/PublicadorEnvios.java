package es.interventores.servidor.kafka;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.kafka.Mensajes.EnvioEnCola;
import es.interventores.servidor.kafka.Mensajes.EnvioProcesado;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Publica en Kafka: la entrada espera la confirmación del broker; los eventos procesados no. */
@Component
public class PublicadorEnvios {
    private static final Logger log = LoggerFactory.getLogger(PublicadorEnvios.class);
    static final int ESPERA_SEGUNDOS = 10;
    private final KafkaTemplate<String, String> kafka;
    private final JsonMapper json;

    public PublicadorEnvios(KafkaTemplate<String, String> kafka, JsonMapper json) {
        this.kafka = kafka;
        this.json = json;
    }

    /** Publica en envios.entrada con clave = mesa. Lanza ErrorKafka si el broker no confirma a tiempo. */
    public void publicarEntrada(EnvioEntrada envio, Long interventorId) {
        enviar(Temas.ENTRADA, envio.mesa(), json.writeValueAsString(new EnvioEnCola(interventorId, envio)));
    }

    /**
     * Publica en envios.procesados con clave = mesa, sin esperar al broker: nadie depende de este evento y
     * esperarlo frenaba al consumidor. Si falla, solo se anota en el registro.
     */
    public void publicarProcesado(EnvioProcesado evento) {
        try {
            kafka.send(Temas.PROCESADOS, evento.mesa(), json.writeValueAsString(evento)).whenComplete((r, e) -> {
                if (e != null) log.warn("No se pudo publicar el evento procesado de la mesa {}: {}", evento.mesa(), e.toString());
            });
        } catch (RuntimeException e) {
            log.warn("No se pudo publicar el evento procesado de la mesa {}: {}", evento.mesa(), e.toString());
        }
    }

    private void enviar(String tema, String clave, String valor) {
        try {
            kafka.send(tema, clave, valor).get(ESPERA_SEGUNDOS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ErrorKafka(e);
        } catch (ExecutionException | TimeoutException | RuntimeException e) {
            throw new ErrorKafka(e);
        }
    }

    /** Kafka no confirmó el mensaje. */
    public static class ErrorKafka extends RuntimeException {
        public ErrorKafka(Throwable causa) {
            super("Kafka no confirmó el mensaje", causa);
        }
    }
}
