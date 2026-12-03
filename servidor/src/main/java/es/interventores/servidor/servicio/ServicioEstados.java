package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.EnvioEstado;
import es.interventores.servidor.dominio.EnvioEstado.Estado;
import es.interventores.servidor.dominio.EnvioEstadoRepository;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * Lleva la tabla envio_estado. No es transaccional: cada operación usa la transacción del repositorio,
 * así un choque por clave repetida se puede capturar y resolver volviendo a leer.
 */
@Service
public class ServicioEstados {
    private final EnvioEstadoRepository estados;

    public ServicioEstados(EnvioEstadoRepository estados) {
        this.estados = estados;
    }

    public Optional<EnvioEstado> buscar(UUID uuid) {
        return estados.findById(uuid);
    }

    /**
     * Registra el envío como ACEPTADO antes de publicarlo. Devuelve true si la fila es nueva (así, si Kafka
     * no confirma, quien la creó puede borrarla). Si ya existía y no estaba GUARDADO, vuelve a ACEPTADO.
     * Lanza 409 si el uuid ya se usó para otra mesa, tipo o interventor.
     */
    public boolean registrarAceptado(EnvioEntrada datos, Long interventorId) {
        Optional<EnvioEstado> previo = estados.findById(datos.uuidCliente());
        if (previo.isPresent()) {
            EnvioEstado e = previo.get();
            if (!e.getInterventorId().equals(interventorId) || !e.getMesaCodigo().equals(datos.mesa())
                    || e.getTipo() != datos.tipo()) {
                throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de envío ya se usó para otros datos.");
            }
            if (e.getEstado() != Estado.GUARDADO) {
                e.aceptado();
                estados.save(e);
            }
            return false;
        }
        try {
            estados.saveAndFlush(new EnvioEstado(datos.uuidCliente(), interventorId, datos.mesa(), datos.tipo()));
            return true;
        } catch (DataIntegrityViolationException e) {
            // Otro reintento simultáneo la creó primero: se trata como una fila ya existente.
            registrarAceptado(datos, interventorId);
            return false;
        }
    }

    /** Se usa cuando Kafka no confirma: solo borra la fila que acabamos de crear. */
    public void olvidar(UUID uuid) {
        estados.deleteById(uuid);
    }

    /** Marca el envío como GUARDADO. Si no hay fila (mensaje que no pasó por la API) la crea. */
    public void marcarGuardado(EnvioEntrada datos, Long interventorId, int version) {
        EnvioEstado e = estados.findById(datos.uuidCliente())
                .orElseGet(() -> new EnvioEstado(datos.uuidCliente(), interventorId, datos.mesa(), datos.tipo()));
        e.guardado(version);
        estados.save(e);
    }

    /** Marca el envío como RECHAZADO, salvo que ya esté GUARDADO (un duplicado rechazado no deshace lo guardado). */
    public void marcarRechazado(EnvioEntrada datos, Long interventorId, String motivo) {
        EnvioEstado e = estados.findById(datos.uuidCliente())
                .orElseGet(() -> new EnvioEstado(datos.uuidCliente(), interventorId, datos.mesa(), datos.tipo()));
        if (e.getEstado() == Estado.GUARDADO) return;
        e.rechazado(motivo);
        estados.save(e);
    }
}
