package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.util.HashSet;
import java.util.Set;

@Entity
public class Interventor {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String usuario;
    private String nombre;
    private String telefono;
    private String passwordHash;
    private boolean coordinacion;
    private boolean activo = true;

    @ManyToMany
    @JoinTable(name = "asignacion",
            joinColumns = @JoinColumn(name = "interventor_id"),
            inverseJoinColumns = @JoinColumn(name = "mesa_id"))
    private Set<Mesa> mesas = new HashSet<>();

    protected Interventor() {}

    public Interventor(String usuario, String nombre, String telefono, String passwordHash, boolean coordinacion) {
        this.usuario = usuario;
        this.nombre = nombre;
        this.telefono = telefono;
        this.passwordHash = passwordHash;
        this.coordinacion = coordinacion;
    }

    public Long getId() { return id; }
    public String getUsuario() { return usuario; }
    public String getNombre() { return nombre; }
    public String getTelefono() { return telefono; }
    public String getPasswordHash() { return passwordHash; }
    public boolean isCoordinacion() { return coordinacion; }
    public boolean isActivo() { return activo; }
    public void setActivo(boolean activo) { this.activo = activo; }
    public Set<Mesa> getMesas() { return mesas; }
}
