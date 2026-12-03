package es.interventores.servidor.dominio;

import jakarta.persistence.*;

@Entity
public class Candidatura {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String siglas;
    private String nombre;
    private int orden;

    protected Candidatura() {}

    public Candidatura(String siglas, String nombre, int orden) {
        this.siglas = siglas;
        this.nombre = nombre;
        this.orden = orden;
    }

    public Long getId() { return id; }
    public String getSiglas() { return siglas; }
    public String getNombre() { return nombre; }
    public int getOrden() { return orden; }
}
