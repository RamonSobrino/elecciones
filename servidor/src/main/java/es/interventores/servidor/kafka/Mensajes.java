package es.interventores.servidor.kafka;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.TipoEnvio;
import java.util.UUID;

/** Formato JSON de los mensajes de Kafka. */
public final class Mensajes {
    private Mensajes() {}

    /** Valor de envios.entrada: los datos del envío y el interventor que lo hizo. */
    public record EnvioEnCola(Long interventorId, EnvioEntrada envio) {}

    /** Valor de envios.procesados. */
    public record EnvioProcesado(String mesa, TipoEnvio tipo, int version, UUID uuidCliente) {}
}
