package es.interventores.servidor.dominio;

import jakarta.persistence.*;
import java.time.OffsetDateTime;
import java.util.UUID;

/**
 * Seguimiento de un envío aceptado por la API de ingesta: ACEPTADO (publicado en Kafka),
 * GUARDADO (ya está en la tabla envio, con su versión) o RECHAZADO (con el motivo).
 */
@Entity
@Table(name = "envio_estado")
public class EnvioEstado {
    public enum Estado { ACEPTADO, GUARDADO, RECHAZADO }

    @Id
    private UUID uuidCliente;
    private Long interventorId;
    private String mesaCodigo;
    @Enumerated(EnumType.STRING)
    private TipoEnvio tipo;
    @Enumerated(EnumType.STRING)
    private Estado estado;
    private String motivo;
    private Integer version;
    private OffsetDateTime actualizadoEn;

    protected EnvioEstado() {}

    public EnvioEstado(UUID uuidCliente, Long interventorId, String mesaCodigo, TipoEnvio tipo) {
        this.uuidCliente = uuidCliente;
        this.interventorId = interventorId;
        this.mesaCodigo = mesaCodigo;
        this.tipo = tipo;
        aceptado();
    }

    public void aceptado() { cambiar(Estado.ACEPTADO, null, null); }
    public void guardado(int version) { cambiar(Estado.GUARDADO, null, version); }
    public void rechazado(String motivo) {
        cambiar(Estado.RECHAZADO, motivo != null && motivo.length() > 1000 ? motivo.substring(0, 1000) : motivo, null);
    }

    private void cambiar(Estado estado, String motivo, Integer version) {
        this.estado = estado;
        this.motivo = motivo;
        this.version = version;
        this.actualizadoEn = OffsetDateTime.now();
    }

    public UUID getUuidCliente() { return uuidCliente; }
    public Long getInterventorId() { return interventorId; }
    public String getMesaCodigo() { return mesaCodigo; }
    public TipoEnvio getTipo() { return tipo; }
    public Estado getEstado() { return estado; }
    public String getMotivo() { return motivo; }
    public Integer getVersion() { return version; }
    public OffsetDateTime getActualizadoEn() { return actualizadoEn; }
}
