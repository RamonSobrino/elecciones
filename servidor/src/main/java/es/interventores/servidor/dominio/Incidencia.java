package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Incidencia comunicada desde una mesa. Su estado cambia; cada cambio queda en {@link IncidenciaHistorial}. */
@Entity
public class Incidencia {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private UUID uuidCliente;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Mesa mesa;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Interventor interventor;
    @Enumerated(EnumType.STRING)
    private CategoriaIncidencia categoria;
    @Enumerated(EnumType.STRING)
    private GravedadIncidencia gravedad;
    private String descripcion;
    @Enumerated(EnumType.STRING)
    private EstadoIncidencia estado = EstadoIncidencia.ABIERTA;
    private OffsetDateTime creadaEnMovil;
    private OffsetDateTime recibidaEn;
    private OffsetDateTime actualizadaEn;

    protected Incidencia() {}

    public Incidencia(UUID uuidCliente, Mesa mesa, Interventor interventor, CategoriaIncidencia categoria,
                      GravedadIncidencia gravedad, String descripcion, OffsetDateTime creadaEnMovil,
                      OffsetDateTime recibidaEn) {
        this.uuidCliente = uuidCliente;
        this.mesa = mesa;
        this.interventor = interventor;
        this.categoria = categoria;
        this.gravedad = gravedad;
        this.descripcion = descripcion;
        this.creadaEnMovil = creadaEnMovil;
        this.recibidaEn = recibidaEn;
        this.actualizadaEn = recibidaEn;
    }

    public Long getId() { return id; }
    public UUID getUuidCliente() { return uuidCliente; }
    public Mesa getMesa() { return mesa; }
    public Interventor getInterventor() { return interventor; }
    public CategoriaIncidencia getCategoria() { return categoria; }
    public GravedadIncidencia getGravedad() { return gravedad; }
    public String getDescripcion() { return descripcion; }
    public EstadoIncidencia getEstado() { return estado; }
    public OffsetDateTime getCreadaEnMovil() { return creadaEnMovil; }
    public OffsetDateTime getRecibidaEn() { return recibidaEn; }
    public OffsetDateTime getActualizadaEn() { return actualizadaEn; }

    public void cambiarEstado(EstadoIncidencia estado, OffsetDateTime cuando) {
        this.estado = estado;
        this.actualizadaEn = cuando;
    }
}
