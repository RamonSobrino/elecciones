package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;

import es.interventores.servidor.kafka.Temas;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.kafka.config.KafkaListenerEndpointRegistry;
import org.springframework.kafka.listener.ConcurrentMessageListenerContainer;
import org.springframework.kafka.listener.MessageListenerContainer;

/** La concurrencia configurada (interventores.kafka.concurrencia, por defecto 6) llega al listener de envios.entrada. */
class ConcurrenciaConsumidorTest extends BaseApiTest {
    @Autowired KafkaListenerEndpointRegistry registro;

    @Test
    void elListenerDeEntradaUsaLaConcurrenciaConfigurada() {
        MessageListenerContainer entrada = registro.getListenerContainers().stream()
                .filter(c -> c.getContainerProperties().getTopics() != null
                        && java.util.Arrays.asList(c.getContainerProperties().getTopics()).contains(Temas.ENTRADA))
                .findFirst().orElseThrow();
        assertEquals(6, ((ConcurrentMessageListenerContainer<?, ?>) entrada).getConcurrency());
    }

    @Test
    void losListenersDeReintentoSiguenActivos() {
        long reintentos = registro.getListenerContainers().stream()
                .filter(c -> c.getContainerProperties().getTopics() != null
                        && java.util.Arrays.stream(c.getContainerProperties().getTopics()).anyMatch(t -> t.startsWith(Temas.ENTRADA + "-retry")))
                .count();
        assertTrue(reintentos > 0, "hay listeners de topics de reintento");
    }
}
