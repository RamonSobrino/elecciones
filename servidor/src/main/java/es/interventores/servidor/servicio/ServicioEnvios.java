package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.*;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ServicioEnvios {
    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final ValidadorEnvio validador;
    private final InterventorRepository interventores;

    public ServicioEnvios(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                          ValidadorEnvio validador, InterventorRepository interventores) {
        this.interventores = interventores;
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
        Interventor yo = interventores.findById(yoDesconectado.getId()).orElseThrow();
        Mesa mesa = mesas.findByCodigo(datos.mesa()).orElseThrow(() -> mesaInexistente(datos));
        comprobar(datos, yo, mesa);
    }

    /** Valida y guarda como versión nueva. Lanza DataIntegrityViolation si choca con otro envío simultáneo. */
    @Transactional
    public Resultado guardar(EnvioEntrada datos, Interventor yoDesconectado) {
        // Se vuelve a cargar dentro de la transacción para poder leer sus mesas (carga perezosa).
        Interventor yo = interventores.findById(yoDesconectado.getId()).orElseThrow();
        Mesa mesa = mesas.findByCodigoParaActualizar(datos.mesa()).orElseThrow(() -> mesaInexistente(datos));
        comprobar(datos, yo, mesa);

        int version = envios.ultimaVersion(mesa, datos.tipo()) + 1;
        Envio envio = new Envio(datos.uuidCliente(), mesa, yo, datos.tipo(), version, datos.votantes(),
                datos.votosBlancos(), datos.votosNulos(), datos.votosCandidaturas(), datos.observaciones(),
                datos.creadoEnMovil(), OffsetDateTime.now());
        return new Resultado(envios.saveAndFlush(envio), false);
    }

    private static ErrorDeDatos mesaInexistente(EnvioEntrada datos) {
        return new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + datos.mesa() + " no existe.");
    }

    private void comprobar(EnvioEntrada datos, Interventor yo, Mesa mesa) {
        boolean asignada = yo.getMesas().stream().anyMatch(m -> m.getId().equals(mesa.getId()));
        if (!asignada && !yo.isCoordinacion()) {
            throw new ErrorDeDatos(HttpStatus.FORBIDDEN, "No tienes asignada la mesa " + datos.mesa() + ".");
        }

        Set<String> siglas;
        if (datos.tipo() == TipoEnvio.ESCRUTINIO_MUNICIPAL) {
            siglas = candidaturas.municipalesDe(mesa.getConcejo()).stream().map(Candidatura::getSiglas)
                    .collect(Collectors.toSet());
            if (siglas.isEmpty()) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                        "El concejo " + mesa.getConcejo() + " no tiene candidaturas municipales registradas.");
            }
        } else {
            siglas = candidaturas.autonomicas().stream().map(Candidatura::getSiglas).collect(Collectors.toSet());
        }
        List<String> errores = validador.validar(datos, mesa.getCenso(), siglas);
        if (!errores.isEmpty()) throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, errores);
    }
}
