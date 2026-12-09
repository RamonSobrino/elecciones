package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ServicioEnvios {
    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CacheCandidaturas candidaturas;
    private final ValidadorEnvio validador;
    private final InterventorRepository interventores;
    private final ServicioAmbito ambitos;

    public ServicioEnvios(EnvioRepository envios, MesaRepository mesas, CacheCandidaturas candidaturas,
                          ValidadorEnvio validador, InterventorRepository interventores, ServicioAmbito ambitos) {
        this.interventores = interventores;
        this.ambitos = ambitos;
        this.envios = envios;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.validador = validador;
    }

    public record Resultado(Envio envio, boolean duplicado) {}

    /** Busca un envío ya recibido con ese identificador (reintento del móvil). */
    @Transactional(readOnly = true)
    public Optional<Resultado> yaRecibido(EnvioEntrada datos, Interventor yo) {
        return envios.findByUuidCliente(datos.uuidCliente()).map(previo -> {
            boolean mismo = previo.getMesa().getCodigo().equals(datos.mesa())
                    && previo.getTipo() == datos.tipo()
                    && previo.getInterventor().getId().equals(yo.getId());
            if (!mismo) {
                throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de envío ya se usó para otros datos.");
            }
            return new Resultado(previo, true);
        });
    }

    /**
     * Validaciones síncronas de la API de ingesta, antes de publicar en Kafka: mesa existente (404),
     * asignada (403) y datos coherentes (422). No guarda nada ni bloquea la mesa.
     */
    @Transactional(readOnly = true)
    public void comprobar(EnvioEntrada datos, Interventor yoDesconectado) {
        Mesa mesa = mesas.findByCodigo(datos.mesa()).orElseThrow(() -> mesaInexistente(datos));
        comprobar(datos, yoDesconectado, mesa);
    }

    /** Valida y guarda como versión nueva. Lanza DataIntegrityViolation si choca con otro envío simultáneo. */
    @Transactional
    public Resultado guardar(EnvioEntrada datos, Interventor yoDesconectado) {
        Mesa mesa = mesas.findByCodigoParaActualizar(datos.mesa()).orElseThrow(() -> mesaInexistente(datos));
        comprobar(datos, yoDesconectado, mesa);
        // Basta una referencia (sin consulta): el interventor ya lo cargó quien nos llama.
        Interventor yo = interventores.getReferenceById(yoDesconectado.getId());

        int version = envios.ultimaVersion(mesa, datos.tipo()) + 1;
        Envio envio = new Envio(datos.uuidCliente(), mesa, yo, datos.tipo(), version, datos.votantes(),
                datos.votosBlancos(), datos.votosNulos(), datos.votosCandidaturas(), datos.observaciones(),
                datos.creadoEnMovil(), OffsetDateTime.now());
        return new Resultado(envios.saveAndFlush(envio), false);
    }

    private static ErrorDeDatos mesaInexistente(EnvioEntrada datos) {
        return new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + datos.mesa() + " no existe.");
    }

    /** Mensaje cuando un interventor intenta cambiar un dato que ya fijó coordinación. */
    public static final String MENSAJE_FIJADO_POR_COORDINACION =
            "Este dato lo ha introducido coordinación y ya no se puede modificar desde la app.";

    /**
     * Permisos sobre una mesa (con un exists, sin cargar las colecciones del usuario): coordinación, cualquiera;
     * el interventor, su mesa asignada; el apoderado, el concejo de la mesa entre los suyos; el coordinador de zona,
     * las mesas de sus zonas (403 "Fuera de tu zona" si no). Lo usan también los documentos, la constitución y las
     * incidencias.
     */
    public void comprobarPermiso(Interventor yo, Mesa mesa) {
        if (yo.isCoordinadorZona()) {
            ambitos.de(yo).exigirMesa(mesa);
            return;
        }
        if (yo.isCoordinacion()) return;
        if (yo.getPerfil() == Perfil.APODERADO) {
            if (!interventores.tieneConcejo(yo.getId(), mesa.getConcejo())) {
                throw new ErrorDeDatos(HttpStatus.FORBIDDEN,
                        "No tienes asignado el concejo de la mesa " + mesa.getCodigo() + " (" + mesa.getConcejo() + ").");
            }
        } else if (!interventores.tieneAsignada(yo.getId(), mesa.getId())) {
            throw new ErrorDeDatos(HttpStatus.FORBIDDEN, "No tienes asignada la mesa " + mesa.getCodigo() + ".");
        }
    }

    private void comprobar(EnvioEntrada datos, Interventor yo, Mesa mesa) {
        comprobarPermiso(yo, mesa);

        // Un dato cuyo envío vigente es de coordinación solo lo puede cambiar coordinación (una consulta).
        if (!yo.isCoordinacion() && envios.vigenteEsDeCoordinacion(mesa, datos.tipo()).orElse(false)) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, MENSAJE_FIJADO_POR_COORDINACION);
        }

        Set<String> siglas;
        if (datos.tipo() == TipoEnvio.ESCRUTINIO_MUNICIPAL) {
            siglas = candidaturas.municipalesDe(mesa.getConcejo());
            if (siglas.isEmpty()) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                        "El concejo " + mesa.getConcejo() + " no tiene candidaturas municipales registradas.");
            }
        } else {
            siglas = candidaturas.autonomicas();
        }
        List<String> errores = validador.validar(datos, mesa.getCenso(), siglas);
        if (!errores.isEmpty()) throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, errores);
    }
}
