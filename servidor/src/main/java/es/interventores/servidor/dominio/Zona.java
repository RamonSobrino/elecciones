package es.interventores.servidor.dominio;

import jakarta.persistence.*;

/** Zona de coordinación: por defecto una Junta Electoral de Zona (partido judicial). Agrupa concejos. */
@Entity
public class Zona {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String codigo;
    private String nombre;
    private int orden;

    protected Zona() {}

    public Zona(String codigo, String nombre, int orden) {
        this.codigo = codigo;
        this.nombre = nombre;
        this.orden = orden;
    }

    public Long getId() { return id; }
    public String getCodigo() { return codigo; }
    public String getNombre() { return nombre; }
    public int getOrden() { return orden; }
    public void setNombre(String nombre) { this.nombre = nombre; }
    public void setOrden(int orden) { this.orden = orden; }
}
