package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import es.interventores.servidor.kafka.PublicadorEnvios;
import es.interventores.servidor.seguridad.InterventorActual;
import es.interventores.servidor.seguridad.ServicioTokens;
import es.interventores.servidor.servicio.*;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
public class Controladores {
    private final InterventorRepository interventores;
    private final PasswordEncoder passwordEncoder;
    private final ServicioTokens tokens;
    private final InterventorActual actual;
    private final ServicioConsultas consultas;
    private final ServicioEnvios envios;
    private final ServicioEstados estados;
    private final PublicadorEnvios publicador;
    private final ServicioResultados resultados;
    private final ServicioAmbito ambitos;
    private final ZonaRepository zonas;

    public Controladores(InterventorRepository interventores, PasswordEncoder passwordEncoder, ServicioTokens tokens,
                         InterventorActual actual, ServicioConsultas consultas, ServicioEnvios envios,
                         ServicioEstados estados, PublicadorEnvios publicador, ServicioResultados resultados,
                         ServicioAmbito ambitos, ZonaRepository zonas) {
        this.ambitos = ambitos;
        this.zonas = zonas;
        this.interventores = interventores;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.actual = actual;
        this.consultas = consultas;
        this.envios = envios;
        this.estados = estados;
        this.publicador = publicador;
        this.resultados = resultados;
    }

    @PostMapping("/auth/login")
    public LoginSalida login(@Valid @RequestBody LoginEntrada entrada) {
        Interventor i = interventores.findByUsuario(entrada.usuario())
                .filter(Interventor::isActivo)
                .filter(x -> passwordEncoder.matches(entrada.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos"));
        // Último login correcto: lo usa el semáforo de cobertura.
        interventores.registrarAcceso(i.getId(), java.time.OffsetDateTime.now());
        List<ZonaRef> suyas = i.isCoordinadorZona()
                ? zonas.deCoordinador(i.getId()).stream().map(z -> new ZonaRef(z.getId(), z.getNombre())).toList()
                : List.of();
        return new LoginSalida(tokens.crear(i), i.getNombre(), i.isCoordinacion(), i.getPerfil(),
                i.isDebeCambiarPassword(), suyas);
    }

    /** Cambio de contraseña del propio usuario; también lo puede hacer con la clave temporal sin cambiar. */
    @PostMapping("/auth/cambiar-password")
    @org.springframework.transaction.annotation.Transactional
    public ResponseEntity<Void> cambiarPassword(@Valid @RequestBody CambiarPasswordEntrada entrada,
                                                @AuthenticationPrincipal Jwt token) {
        Interventor yo = actual.de(token);
        if (!passwordEncoder.matches(entrada.actual(), yo.getPasswordHash())) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "La contraseña actual no es correcta.");
        }
        if (entrada.actual().equals(entrada.nueva())) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "La nueva contraseña debe ser distinta de la actual.");
        }
        yo.setPasswordHash(passwordEncoder.encode(entrada.nueva()));
        yo.setDebeCambiarPassword(false);
        interventores.save(yo);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/salud")
    public Map<String, String> salud() {
        return Map.of("estado", "ok");
    }

    @GetMapping("/mis-mesas")
    public MisMesasSalida misMesas(@AuthenticationPrincipal Jwt token) {
        return consultas.misMesas(actual.de(token).getId());
    }

    /**
     * API de ingesta. Si el envío ya está guardado responde como siempre (200 o 409). Si no, lo valida,
     * lo anota como ACEPTADO, lo publica en Kafka y responde 202; lo guarda el consumidor.
     * Un reintento de un envío aún no guardado se vuelve a publicar: el consumidor es idempotente.
     */
    @PostMapping("/envios")
    public ResponseEntity<?> enviar(@Valid @RequestBody EnvioEntrada datos, @AuthenticationPrincipal Jwt token) {
        Interventor yo = actual.de(token);
        Optional<ServicioEnvios.Resultado> guardado = envios.yaRecibido(datos, yo);
        if (guardado.isPresent()) {
            Envio e = guardado.get().envio();
            return ResponseEntity.ok(new EnvioSalida(e.getUuidCliente(), datos.mesa(), e.getTipo(), e.getVersion(),
                    e.getRecibidoEn(), true));
        }
        envios.comprobar(datos, yo);
        // Se anota antes de publicar para que el consumidor nunca llegue antes que la fila ACEPTADO.
        boolean nuevo = estados.registrarAceptado(datos, yo.getId());
        try {
            publicador.publicarEntrada(datos, yo.getId());
        } catch (PublicadorEnvios.ErrorKafka e) {
            if (nuevo) estados.olvidar(datos.uuidCliente());
            throw new ErrorDeDatos(HttpStatus.SERVICE_UNAVAILABLE, "Servidor ocupado, se reintentará");
        }
        return ResponseEntity.accepted().body(new EnvioAceptado(datos.uuidCliente(), EnvioEstado.Estado.ACEPTADO.name()));
    }

    /** Estado de un envío: solo su interventor o coordinación. */
    @GetMapping("/envios/{uuid}/estado")
    public EstadoSalida estado(@PathVariable UUID uuid, @AuthenticationPrincipal Jwt token) {
        Interventor yo = actual.de(token);
        EnvioEstado e = estados.buscar(uuid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "No existe un envío con ese identificador."));
        if (!e.getInterventorId().equals(yo.getId()) && !yo.isCoordinacion()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ese envío es de otro interventor.");
        }
        return new EstadoSalida(e.getUuidCliente(), e.getEstado().name(), e.getMotivo(), e.getVersion(), e.getActualizadoEn());
    }

    /** Resultados de toda Asturias: solo coordinación central. */
    @GetMapping("/resultados")
    public ServicioResultados.Resumen resultados(@AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        return resultados.calcular();
    }

    @GetMapping("/coordinacion/mesas-pendientes")
    public List<ServicioConsultas.MesaPendiente> pendientes(@RequestParam String tipo, @AuthenticationPrincipal Jwt token) {
        return consultas.mesasPendientes(tipo, ambitos.de(token));
    }
}
