package es.interventores.servidor.dominio;

import jakarta.persistence.*;

/** Concejo (ayuntamiento) y su número legal de concejales. */
@Entity
public class Concejo {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String ine;
    private String nombre;
    private int concejales;
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "zona_id")
    private Zona zona;

    protected Concejo() {}

    public Concejo(String ine, String nombre, int concejales) {
        this.ine = ine;
        this.nombre = nombre;
        this.concejales = concejales;
    }

    public Long getId() { return id; }
    public String getIne() { return ine; }
    public String getNombre() { return nombre; }
    public int getConcejales() { return concejales; }
    public Zona getZona() { return zona; }
    public void setZona(Zona zona) { this.zona = zona; }
}
