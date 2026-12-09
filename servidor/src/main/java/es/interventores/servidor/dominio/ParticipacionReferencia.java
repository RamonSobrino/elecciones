package es.interventores.servidor.dominio;

import jakarta.persistence.*;

/** Participación de una elección anterior en un concejo a una hora (14, 18 o FINAL); sin concejo = toda Asturias. */
@Entity
@Table(name = "participacion_referencia")
public class ParticipacionReferencia {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String eleccion;
    @ManyToOne(fetch = FetchType.LAZY)
    private Concejo concejo;
    private String hora;
    private int censo;
    private int votantes;

    protected ParticipacionReferencia() {}

    public ParticipacionReferencia(String eleccion, Concejo concejo, String hora, int censo, int votantes) {
        this.eleccion = eleccion;
        this.concejo = concejo;
        this.hora = hora;
        this.censo = censo;
        this.votantes = votantes;
    }

    public Long getId() { return id; }
    public String getEleccion() { return eleccion; }
    /** null = ámbito Asturias. */
    public Concejo getConcejo() { return concejo; }
    public String getHora() { return hora; }
    public int getCenso() { return censo; }
    public int getVotantes() { return votantes; }
}
