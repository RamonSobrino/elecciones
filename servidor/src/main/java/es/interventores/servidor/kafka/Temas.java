package es.interventores.servidor.kafka;

/** Nombres de los topics de Kafka. */
public final class Temas {
    private Temas() {}

    /** Envíos aceptados por la API, pendientes de guardar. Clave = código de mesa. */
    public static final String ENTRADA = "envios.entrada";
    /** Eventos de envíos ya guardados. Clave = código de mesa. */
    public static final String PROCESADOS = "envios.procesados";
    /** Cola de mensajes muertos: envíos que no se pudieron guardar nunca. */
    public static final String RECHAZADOS = "envios.rechazados";
}
