package es.interventores.servidor.dominio;

/** Tipo de un documento (foto) subido a una mesa. Los dos primeros son las actas de escrutinio. */
public enum TipoDocumento {
    ESCRUTINIO(6),
    ESCRUTINIO_MUNICIPAL(6),
    /** Acta de constitución de la mesa. */
    CONSTITUCION(6),
    /** Foto de una incidencia (va ligada a ella). */
    INCIDENCIA(6),
    OTRO(10);

    private final int maxFotos;

    TipoDocumento(int maxFotos) { this.maxFotos = maxFotos; }

    /** Máximo de fotos por (mesa, tipo, usuario); con INCIDENCIA, por incidencia. */
    public int maxFotos() { return maxFotos; }

    public boolean esActa() { return this == ESCRUTINIO || this == ESCRUTINIO_MUNICIPAL; }
}
