package es.interventores.servidor.kafka;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.kafka.Mensajes.EnvioEnCola;
import es.interventores.servidor.kafka.Mensajes.EnvioProcesado;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** Publica en Kafka esperando la confirmación del broker. */
@Component
public class PublicadorEnvios {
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

    /** Publica en envios.procesados con clave = mesa. */
    public void publicarProcesado(EnvioProcesado evento) {
        enviar(Temas.PROCESADOS, evento.mesa(), json.writeValueAsString(evento));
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
