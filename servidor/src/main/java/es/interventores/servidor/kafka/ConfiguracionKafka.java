package es.interventores.servidor.kafka;

import java.util.function.Consumer;
import org.apache.kafka.clients.admin.NewTopic;
import org.apache.kafka.common.TopicPartition;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.annotation.EnableKafka;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.retrytopic.DeadLetterPublishingRecovererFactory;
import org.springframework.kafka.retrytopic.RetryTopicConfigurationSupport;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

/**
 * Topics y cola de mensajes muertos. @RetryableTopic crea los topics de reintento y un topic
 * "envios.entrada-dlt"; aquí se redirige el último salto a envios.rechazados (el -dlt queda sin uso).
 */
@Configuration
@EnableKafka
public class ConfiguracionKafka extends RetryTopicConfigurationSupport {

    private final int replicas;
    private final ObjectProvider<KafkaTemplate<String, String>> plantilla;

    public ConfiguracionKafka(@Value("${interventores.kafka.replicas:1}") int replicas,
                              ObjectProvider<KafkaTemplate<String, String>> plantilla) {
        this.replicas = replicas;
        this.plantilla = plantilla;
    }

    /** Los reintentos con espera necesitan un planificador propio. */
    @Bean
    ThreadPoolTaskScheduler planificadorReintentos() {
        ThreadPoolTaskScheduler p = new ThreadPoolTaskScheduler();
        p.setPoolSize(1);
        p.setThreadNamePrefix("reintentos-kafka-");
        return p;
    }

    @Bean
    NewTopic topicEntrada() {
        return topic(Temas.ENTRADA, 6);
    }

    @Bean
    NewTopic topicProcesados() {
        return topic(Temas.PROCESADOS, 3);
    }

    @Bean
    NewTopic topicRechazados() {
        return topic(Temas.RECHAZADOS, 1);
    }

    private NewTopic topic(String nombre, int particiones) {
        return TopicBuilder.name(nombre).partitions(particiones).replicas(replicas)
                .config("min.insync.replicas", replicas > 1 ? "2" : "1").build();
    }

    @Override
    protected Consumer<DeadLetterPublishingRecovererFactory> configureDeadLetterPublishingContainerFactory() {
        return factoria -> factoria.setDeadLetterPublisherCreator((plantillasDelMarco, destino) ->
                // Plantilla propia: la del marco busca el topic en su tabla de reintentos y no conoce envios.rechazados.
                new DeadLetterPublishingRecoverer(registroSalida -> plantilla.getObject(), (registro, error) -> {
                    TopicPartition salto = destino.apply(registro, error);
                    return salto.topic().endsWith("-dlt") ? new TopicPartition(Temas.RECHAZADOS, 0) : salto;
                }));
    }
}
