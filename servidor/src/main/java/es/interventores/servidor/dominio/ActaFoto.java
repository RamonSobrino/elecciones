package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Metadatos de la foto de un acta de escrutinio. El fichero está en el almacén ({@code ruta}). Nunca se modifica. */
@Entity
@Table(name = "acta_foto")
public class ActaFoto {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private UUID uuidCliente;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Mesa mesa;
    @Enumerated(EnumType.STRING)
    private TipoDocumento tipo;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Interventor interventor;
    private String ruta;
    private String contentType;
    private int bytes;
    private String sha256;
    private Integer ancho;
    private Integer alto;
    private OffsetDateTime creadaEnMovil;
    private OffsetDateTime recibidaEn;
    /** Incidencia a la que pertenece la foto (solo con tipo INCIDENCIA). */
    private Long incidenciaId;
    /** Descripción libre (para OTRO). */
    private String descripcion;

    protected ActaFoto() {}

    public ActaFoto(UUID uuidCliente, Mesa mesa, TipoDocumento tipo, Interventor interventor, String ruta,
                    String contentType, int bytes, String sha256, Integer ancho, Integer alto,
                    OffsetDateTime creadaEnMovil, OffsetDateTime recibidaEn, Long incidenciaId, String descripcion) {
        this.uuidCliente = uuidCliente;
        this.mesa = mesa;
        this.tipo = tipo;
        this.interventor = interventor;
        this.ruta = ruta;
        this.contentType = contentType;
        this.bytes = bytes;
        this.sha256 = sha256;
        this.ancho = ancho;
        this.alto = alto;
        this.creadaEnMovil = creadaEnMovil;
        this.recibidaEn = recibidaEn;
        this.incidenciaId = incidenciaId;
        this.descripcion = descripcion;
    }

    public Long getId() { return id; }
    public UUID getUuidCliente() { return uuidCliente; }
    public Mesa getMesa() { return mesa; }
    public TipoDocumento getTipo() { return tipo; }
    public Interventor getInterventor() { return interventor; }
    public String getRuta() { return ruta; }
    public String getContentType() { return contentType; }
    public int getBytes() { return bytes; }
    public String getSha256() { return sha256; }
    public Integer getAncho() { return ancho; }
    public Integer getAlto() { return alto; }
    public OffsetDateTime getCreadaEnMovil() { return creadaEnMovil; }
    public OffsetDateTime getRecibidaEn() { return recibidaEn; }
    public Long getIncidenciaId() { return incidenciaId; }
    public String getDescripcion() { return descripcion; }
}
