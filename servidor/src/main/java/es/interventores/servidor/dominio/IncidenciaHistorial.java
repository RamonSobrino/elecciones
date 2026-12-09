package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.OffsetDateTime;

/** Una fila al crear la incidencia y otra por cada cambio de estado o nota. */
@Entity
@Table(name = "incidencia_historial")
public class IncidenciaHistorial {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Incidencia incidencia;
    @Enumerated(EnumType.STRING)
    private EstadoIncidencia estado;
    private String nota;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "usuario_id")
    private Interventor usuario;
    @Column(name = "en")
    private OffsetDateTime en;

    protected IncidenciaHistorial() {}

    public IncidenciaHistorial(Incidencia incidencia, EstadoIncidencia estado, String nota, Interventor usuario,
                               OffsetDateTime en) {
        this.incidencia = incidencia;
        this.estado = estado;
        this.nota = nota;
        this.usuario = usuario;
        this.en = en;
    }

    public Long getId() { return id; }
    public Incidencia getIncidencia() { return incidencia; }
    public EstadoIncidencia getEstado() { return estado; }
    public String getNota() { return nota; }
    public Interventor getUsuario() { return usuario; }
    public OffsetDateTime getEn() { return en; }
}
