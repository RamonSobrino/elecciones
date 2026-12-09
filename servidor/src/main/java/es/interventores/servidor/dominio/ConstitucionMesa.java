package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.LocalTime;
import java.time.OffsetDateTime;
import java.util.UUID;

/** Confirmación de constitución de una mesa. Nunca se modifica: vale la última recibida para la mesa. */
@Entity
@Table(name = "constitucion_mesa")
public class ConstitucionMesa {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private UUID uuidCliente;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Mesa mesa;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Interventor interventor;
    private boolean constituida;
    private LocalTime hora;
    private String observaciones;
    /** La puso coordinación (el interventor ya no puede cambiarla). */
    private boolean coordinacion;
    private OffsetDateTime creadaEnMovil;
    private OffsetDateTime recibidaEn;

    protected ConstitucionMesa() {}

    public ConstitucionMesa(UUID uuidCliente, Mesa mesa, Interventor interventor, boolean constituida, LocalTime hora,
                            String observaciones, boolean coordinacion, OffsetDateTime creadaEnMovil,
                            OffsetDateTime recibidaEn) {
        this.uuidCliente = uuidCliente;
        this.mesa = mesa;
        this.interventor = interventor;
        this.constituida = constituida;
        this.hora = hora;
        this.observaciones = observaciones;
        this.coordinacion = coordinacion;
        this.creadaEnMovil = creadaEnMovil;
        this.recibidaEn = recibidaEn;
    }

    public Long getId() { return id; }
    public UUID getUuidCliente() { return uuidCliente; }
    public Mesa getMesa() { return mesa; }
    public Interventor getInterventor() { return interventor; }
    public boolean isConstituida() { return constituida; }
    public LocalTime getHora() { return hora; }
    public String getObservaciones() { return observaciones; }
    public boolean isCoordinacion() { return coordinacion; }
    public OffsetDateTime getCreadaEnMovil() { return creadaEnMovil; }
    public OffsetDateTime getRecibidaEn() { return recibidaEn; }
}
