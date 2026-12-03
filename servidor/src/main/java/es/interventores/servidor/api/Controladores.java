package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import es.interventores.servidor.seguridad.InterventorActual;
import es.interventores.servidor.seguridad.ServicioTokens;
import es.interventores.servidor.servicio.*;
import jakarta.validation.Valid;
import java.util.List;
import java.util.Map;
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
    private final RecepcionEnvios recepcion;
    private final ServicioResultados resultados;

    public Controladores(InterventorRepository interventores, PasswordEncoder passwordEncoder, ServicioTokens tokens,
                         InterventorActual actual, ServicioConsultas consultas, RecepcionEnvios recepcion,
                         ServicioResultados resultados) {
        this.interventores = interventores;
        this.passwordEncoder = passwordEncoder;
        this.tokens = tokens;
        this.actual = actual;
        this.consultas = consultas;
        this.recepcion = recepcion;
        this.resultados = resultados;
    }

    @PostMapping("/auth/login")
    public LoginSalida login(@Valid @RequestBody LoginEntrada entrada) {
        Interventor i = interventores.findByUsuario(entrada.usuario())
                .filter(Interventor::isActivo)
                .filter(x -> passwordEncoder.matches(entrada.password(), x.getPasswordHash()))
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Usuario o contraseña incorrectos"));
        return new LoginSalida(tokens.crear(i), i.getNombre(), i.isCoordinacion());
    }

    @GetMapping("/salud")
    public Map<String, String> salud() {
        return Map.of("estado", "ok");
    }

    @GetMapping("/mis-mesas")
    public MisMesasSalida misMesas(@AuthenticationPrincipal Jwt token) {
        return consultas.misMesas(actual.de(token).getId());
    }

    @PostMapping("/envios")
    public ResponseEntity<EnvioSalida> enviar(@Valid @RequestBody EnvioEntrada datos, @AuthenticationPrincipal Jwt token) {
        Interventor yo = actual.de(token);
        ServicioEnvios.Resultado r = recepcion.recibir(datos, yo);
        Envio e = r.envio();
        EnvioSalida salida = new EnvioSalida(e.getUuidCliente(), datos.mesa(), e.getTipo(), e.getVersion(),
                e.getRecibidoEn(), r.duplicado());
        return ResponseEntity.status(r.duplicado() ? HttpStatus.OK : HttpStatus.CREATED).body(salida);
    }

    @GetMapping("/resultados")
    public ServicioResultados.Resumen resultados() {
        return resultados.calcular();
    }

    @GetMapping("/coordinacion/mesas-pendientes")
    public List<ServicioConsultas.MesaPendiente> pendientes(@RequestParam TipoEnvio tipo) {
        return consultas.mesasPendientes(tipo);
    }
}
