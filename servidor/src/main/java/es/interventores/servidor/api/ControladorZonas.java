package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.servicio.ServicioAmbito;
import es.interventores.servidor.servicio.ServicioZonas;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Zonas de coordinación. Ver una zona: coordinación central o de zona (las suyas); editarlas: solo central. */
@RestController
@RequestMapping("/coordinacion/zonas")
public class ControladorZonas {
    private final ServicioZonas zonas;
    private final ServicioAmbito ambitos;

    public ControladorZonas(ServicioZonas zonas, ServicioAmbito ambitos) {
        this.zonas = zonas;
        this.ambitos = ambitos;
    }

    @GetMapping
    public List<ZonaSalida> listar(@AuthenticationPrincipal Jwt token) {
        return zonas.listar(ambitos.de(token));
    }

    @PostMapping
    public ResponseEntity<ZonaSalida> crear(@Valid @RequestBody ZonaNueva entrada, @AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        return ResponseEntity.status(HttpStatus.CREATED).body(zonas.crear(entrada));
    }

    @PutMapping("/{id}")
    public ZonaSalida editar(@PathVariable Long id, @Valid @RequestBody ZonaEdicion entrada,
                             @AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        return zonas.editar(id, entrada);
    }

    /** Mueve los concejos indicados a esta zona (los quita de la anterior). */
    @PutMapping("/{id}/concejos")
    public ZonaSalida moverConcejos(@PathVariable Long id, @Valid @RequestBody ZonaConcejosEntrada entrada,
                                    @AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        return zonas.moverConcejos(id, entrada.concejos());
    }

    /** Solo si la zona no tiene concejos (409 si no). */
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> borrar(@PathVariable Long id, @AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        zonas.borrar(id);
        return ResponseEntity.noContent().build();
    }

    /** Vuelve a la asignación de las Juntas Electorales de Zona. */
    @PostMapping("/restablecer")
    public List<ZonaSalida> restablecer(@AuthenticationPrincipal Jwt token) {
        ambitos.de(token).exigirCentral();
        return zonas.restablecer();
    }
}
