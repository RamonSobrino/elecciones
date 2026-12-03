package es.interventores.servidor.dominio;

import jakarta.persistence.*;

@Entity
public class Circunscripcion {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String nombre;
    private int escanos;

    protected Circunscripcion() {}

    public Circunscripcion(String nombre, int escanos) {
        this.nombre = nombre;
        this.escanos = escanos;
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public int getEscanos() { return escanos; }
}
