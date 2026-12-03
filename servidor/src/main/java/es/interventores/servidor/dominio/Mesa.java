package es.interventores.servidor.dominio;

import jakarta.persistence.*;

@Entity
public class Mesa {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String codigo;
    private String concejo;
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    private Circunscripcion circunscripcion;
    private String colegio;
    private int censo;

    protected Mesa() {}

    public Mesa(String codigo, String concejo, Circunscripcion circunscripcion, String colegio, int censo) {
        this.codigo = codigo;
        this.concejo = concejo;
        this.circunscripcion = circunscripcion;
        this.colegio = colegio;
        this.censo = censo;
    }

    public Long getId() { return id; }
    public String getCodigo() { return codigo; }
    public String getConcejo() { return concejo; }
    public Circunscripcion getCircunscripcion() { return circunscripcion; }
    public String getColegio() { return colegio; }
    public int getCenso() { return censo; }
}
