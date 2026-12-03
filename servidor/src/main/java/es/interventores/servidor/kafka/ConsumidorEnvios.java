package es.interventores.servidor.kafka;

import es.interventores.servidor.dominio.Envio;
import es.interventores.servidor.dominio.Interventor;
import es.interventores.servidor.dominio.InterventorRepository;
import es.interventores.servidor.kafka.Mensajes.EnvioEnCola;
import es.interventores.servidor.kafka.Mensajes.EnvioProcesado;
import es.interventores.servidor.servicio.ErrorDeDatos;
import es.interventores.servidor.servicio.RecepcionEnvios;
import es.interventores.servidor.servicio.ServicioEnvios;
import es.interventores.servidor.servicio.ServicioEstados;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.kafka.annotation.BackOff;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.kafka.annotation.RetryableTopic;
import org.springframework.kafka.support.Acknowledgment;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

/**
 * Guarda los envíos de envios.entrada reutilizando la lógica síncrona (idempotente por uuidCliente).
 * Errores temporales: reintentos con espera creciente en topics de reintento. Errores permanentes:
 * directos a envios.rechazados. El offset se confirma solo después de guardar.
 */
@Component
public class ConsumidorEnvios {
    private static final Logger log = LoggerFactory.getLogger(ConsumidorEnvios.class);

    private final RecepcionEnvios recepcion;
    private final InterventorRepository interventores;
    private final ServicioEstados estados;
    private final PublicadorEnvios publicador;
    private final JsonMapper json;

    public ConsumidorEnvios(RecepcionEnvios recepcion, InterventorRepository interventores, ServicioEstados estados,
                            PublicadorEnvios publicador, JsonMapper json) {
        this.recepcion = recepcion;
        this.interventores = interventores;
        this.estados = estados;
        this.publicador = publicador;
        this.json = json;
    }

    @RetryableTopic(
            attempts = "${interventores.kafka.intentos:4}",
            backOff = @BackOff(delayString = "${interventores.kafka.espera-ms:30000}",
                    multiplierString = "${interventores.kafka.multiplicador:4}"),
            exclude = ErrorPermanente.class,
            numPartitions = "3",
            // Los topics de reintento tienen poco tráfico: un hilo por topic basta.
            concurrency = "${interventores.kafka.concurrencia-reintentos:1}",
            replicationFactor = "${interventores.kafka.replicas:1}",
            autoStartDltHandler = "false")
    // Un hilo por partición (clave = mesa): los envíos de una mesa se siguen guardando en orden.
    @KafkaListener(topics = Temas.ENTRADA, groupId = "guardado-envios",
            concurrency = "${interventores.kafka.concurrencia:6}")
    public void procesar(ConsumerRecord<String, String> registro, Acknowledgment ack) {
        EnvioEnCola mensaje;
        try {
            mensaje = json.readValue(registro.value(), EnvioEnCola.class);
        } catch (JacksonException e) {
            throw new ErrorPermanente("El mensaje no es un JSON de envío legible.", e);
        }
        Interventor yo = interventores.findById(mensaje.interventorId())
                .orElseThrow(() -> new ErrorPermanente("El interventor " + mensaje.interventorId() + " no existe.", null));

        ServicioEnvios.Resultado r;
        try {
            r = recepcion.recibir(mensaje.envio(), yo);
        } catch (ErrorDeDatos e) {
            if (e.getEstado() == HttpStatus.SERVICE_UNAVAILABLE) throw e; // temporal: se reintenta
            throw new ErrorPermanente(e.getMessage(), e);
        }
        Envio envio = r.envio();
        estados.marcarGuardado(mensaje.envio(), yo.getId(), envio.getVersion());
        publicador.publicarProcesado(new EnvioProcesado(mensaje.envio().mesa(), envio.getTipo(),
                envio.getVersion(), envio.getUuidCliente()));
        ack.acknowledge();
    }
}
