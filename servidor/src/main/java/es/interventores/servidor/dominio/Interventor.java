package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.util.HashSet;
import java.util.Set;
import org.hibernate.annotations.BatchSize;

/** Usuario de la aplicación (la tabla se llama interventor por compatibilidad): interventor, apoderado o coordinación. */
@Entity
public class Interventor {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String usuario;
    private String nombre;
    private String telefono;
    private String passwordHash;
    /** Se mantiene sincronizada con {@code perfil == COORDINACION} (las consultas de envíos usan esta columna). */
    private boolean coordinacion;
    private boolean activo = true;
    @Enumerated(EnumType.STRING)
    private Perfil perfil = Perfil.INTERVENTOR;
    private String apellidos = "";
    private String dni;
    private String email;
    private String notas;
    private boolean debeCambiarPassword;

    @ManyToMany
    @BatchSize(size = 100)
    @JoinTable(name = "asignacion",
            joinColumns = @JoinColumn(name = "interventor_id"),
            inverseJoinColumns = @JoinColumn(name = "mesa_id"))
    private Set<Mesa> mesas = new HashSet<>();

    /** Concejos de un apoderado (vacío en los demás perfiles). */
    @ManyToMany
    @BatchSize(size = 100)
    @JoinTable(name = "apoderado_concejo",
            joinColumns = @JoinColumn(name = "interventor_id"),
            inverseJoinColumns = @JoinColumn(name = "concejo_id"))
    private Set<Concejo> concejos = new HashSet<>();

    protected Interventor() {}

    public Interventor(String usuario, String nombre, String telefono, String passwordHash, boolean coordinacion) {
        this.usuario = usuario;
        this.nombre = nombre;
        this.telefono = telefono;
        this.passwordHash = passwordHash;
        this.coordinacion = coordinacion;
        this.perfil = coordinacion ? Perfil.COORDINACION : Perfil.INTERVENTOR;
    }

    public Interventor(String usuario, String nombre, String telefono, String passwordHash, Perfil perfil) {
        this(usuario, nombre, telefono, passwordHash, perfil == Perfil.COORDINACION);
        this.perfil = perfil;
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
    public Set<Concejo> getConcejos() { return concejos; }
    public Perfil getPerfil() { return perfil; }
    public String getApellidos() { return apellidos; }
    public String getDni() { return dni; }
    public String getEmail() { return email; }
    public String getNotas() { return notas; }
    public boolean isDebeCambiarPassword() { return debeCambiarPassword; }

    public void setPasswordHash(String passwordHash) { this.passwordHash = passwordHash; }
    public void setDebeCambiarPassword(boolean debe) { this.debeCambiarPassword = debe; }

    /** Actualiza los datos personales (los vacíos opcionales se guardan como nulos). */
    public void setDatosPersonales(String nombre, String apellidos, String dni, String telefono, String email, String notas) {
        this.nombre = nombre;
        this.apellidos = apellidos == null ? "" : apellidos;
        this.dni = dni;
        this.telefono = telefono == null ? "" : telefono;
        this.email = email;
        this.notas = notas;
    }

    /** Nombre y apellidos para mostrar. */
    public String getNombreCompleto() {
        return apellidos == null || apellidos.isBlank() ? nombre : nombre + " " + apellidos;
    }
}
