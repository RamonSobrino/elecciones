package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Un envío recibido desde un móvil. Nunca se modifica: una corrección es un envío
 * nuevo con versión mayor para la misma mesa y tipo.
 */
@Entity
public class Envio {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    /** Lo genera el móvil al guardar; un reintento llega con el mismo valor. */
    private UUID uuidCliente;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Mesa mesa;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Interventor interventor;
    @Enumerated(EnumType.STRING)
    private TipoEnvio tipo;
    private int version;
    private int votantes;
    private Integer votosBlancos;
    private Integer votosNulos;
    private String observaciones;
    private OffsetDateTime creadoEnMovil;
    private OffsetDateTime recibidoEn;

    @ElementCollection(fetch = FetchType.EAGER)
    @org.hibernate.annotations.BatchSize(size = 500)
    @CollectionTable(name = "envio_voto", joinColumns = @JoinColumn(name = "envio_id"))
    @MapKeyColumn(name = "siglas")
    @Column(name = "votos")
    private Map<String, Integer> votosCandidaturas = new LinkedHashMap<>();

    protected Envio() {}

    public Envio(UUID uuidCliente, Mesa mesa, Interventor interventor, TipoEnvio tipo, int version,
                 int votantes, Integer votosBlancos, Integer votosNulos, Map<String, Integer> votosCandidaturas,
                 String observaciones, OffsetDateTime creadoEnMovil, OffsetDateTime recibidoEn) {
        this.uuidCliente = uuidCliente;
        this.mesa = mesa;
        this.interventor = interventor;
        this.tipo = tipo;
        this.version = version;
        this.votantes = votantes;
        this.votosBlancos = votosBlancos;
        this.votosNulos = votosNulos;
        if (votosCandidaturas != null) this.votosCandidaturas.putAll(votosCandidaturas);
        this.observaciones = observaciones == null ? "" : observaciones;
        this.creadoEnMovil = creadoEnMovil;
        this.recibidoEn = recibidoEn;
    }

    public Long getId() { return id; }
    public UUID getUuidCliente() { return uuidCliente; }
    public Mesa getMesa() { return mesa; }
    public Interventor getInterventor() { return interventor; }
    public TipoEnvio getTipo() { return tipo; }
    public int getVersion() { return version; }
    public int getVotantes() { return votantes; }
    public Integer getVotosBlancos() { return votosBlancos; }
    public Integer getVotosNulos() { return votosNulos; }
    public Map<String, Integer> getVotosCandidaturas() { return votosCandidaturas; }
    public String getObservaciones() { return observaciones; }
    public OffsetDateTime getCreadoEnMovil() { return creadoEnMovil; }
    public OffsetDateTime getRecibidoEn() { return recibidoEn; }
}
