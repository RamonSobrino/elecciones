package es.interventores.servidor.dominio;

import jakarta.persistence.*;

/**
 * Candidatura de una elección. Las autonómicas no tienen concejo; las municipales pertenecen a un concejo
 * (las mismas siglas pueden repetirse en concejos distintos).
 */
@Entity
public class Candidatura {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String siglas;
    private String nombre;
    private int orden;
    @Enumerated(EnumType.STRING)
    private Eleccion eleccion = Eleccion.AUTONOMICA;
    @ManyToOne(fetch = FetchType.LAZY)
    private Concejo concejo;

    protected Candidatura() {}

    public Candidatura(String siglas, String nombre, int orden) {
        this.siglas = siglas;
        this.nombre = nombre;
        this.orden = orden;
    }

    /** Candidatura municipal de un concejo. */
    public Candidatura(String siglas, String nombre, int orden, Concejo concejo) {
        this(siglas, nombre, orden);
        this.eleccion = Eleccion.MUNICIPAL;
        this.concejo = concejo;
    }

    public Long getId() { return id; }
    public String getSiglas() { return siglas; }
    public String getNombre() { return nombre; }
    public int getOrden() { return orden; }
    public Eleccion getEleccion() { return eleccion; }
    public Concejo getConcejo() { return concejo; }
}
