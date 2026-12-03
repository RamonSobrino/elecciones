package es.interventores.servidor.dominio;

import java.util.List;

public enum TipoEnvio {
    PARTICIPACION_12(12),
    PARTICIPACION_14(14),
    PARTICIPACION_16(16),
    PARTICIPACION_18(18),
    /** Escrutinio autonómico (el nombre se conserva por compatibilidad). */
    ESCRUTINIO(0),
    /** Escrutinio municipal: candidaturas propias del concejo de la mesa. */
    ESCRUTINIO_MUNICIPAL(0);

    /** Los cuatro cortes de participación, por orden de hora. */
    public static final List<TipoEnvio> PARTICIPACIONES =
            List.of(PARTICIPACION_12, PARTICIPACION_14, PARTICIPACION_16, PARTICIPACION_18);

    private final int hora;

    TipoEnvio(int hora) { this.hora = hora; }

    /** Hora de la lectura (12, 14, 16 o 18); 0 para el escrutinio. */
    public int hora() { return hora; }

    public boolean esEscrutinio() { return this == ESCRUTINIO || this == ESCRUTINIO_MUNICIPAL; }

    public boolean esParticipacion() { return !esEscrutinio(); }
}
