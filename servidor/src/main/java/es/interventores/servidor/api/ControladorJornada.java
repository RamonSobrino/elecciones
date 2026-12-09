package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.Interventor;
import es.interventores.servidor.dominio.ConstitucionMesa;
import es.interventores.servidor.dominio.Incidencia;
import es.interventores.servidor.seguridad.InterventorActual;
import es.interventores.servidor.servicio.*;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Seguimiento de la jornada: constitución de la mesa, incidencias y semáforo de cobertura. */
@RestController
public class ControladorJornada {
    private final ServicioConstitucion constitucion;
    private final ServicioIncidencias incidencias;
    private final ServicioCobertura cobertura;
    private final ServicioAmbito ambitos;
    private final InterventorActual actual;

    public ControladorJornada(ServicioConstitucion constitucion, ServicioIncidencias incidencias,
                              ServicioCobertura cobertura, ServicioAmbito ambitos, InterventorActual actual) {
        this.constitucion = constitucion;
        this.incidencias = incidencias;
        this.cobertura = cobertura;
        this.ambitos = ambitos;
        this.actual = actual;
    }

    /** 201 guardada; 200 reintento con el mismo uuid y mismos datos; 409 otro uuid-datos o dato fijado por coordinación. */
    @PostMapping("/constitucion")
    public ResponseEntity<ConstitucionRespuesta> constitucion(@Valid @RequestBody ConstitucionEntrada entrada,
                                                              @AuthenticationPrincipal Jwt token) {
        Interventor yo = actual.de(token);
        ServicioConstitucion.Resultado r = constitucion.registrar(entrada, yo);
        ConstitucionMesa c = r.constitucion();
        return ResponseEntity.status(r.duplicada() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(new ConstitucionRespuesta(c.getUuidCliente(), r.mesa(), c.isConstituida(),
                        c.getHora() == null ? null : c.getHora().format(ServicioConstitucion.HORA),
                        c.getObservaciones(), c.isCoordinacion(), c.getRecibidaEn()));
    }

    @PostMapping("/incidencias")
    public ResponseEntity<IncidenciaRespuesta> crearIncidencia(@Valid @RequestBody IncidenciaEntrada entrada,
                                                               @AuthenticationPrincipal Jwt token) {
        ServicioIncidencias.Resultado r = incidencias.crear(entrada, actual.de(token));
        Incidencia i = r.incidencia();
        return ResponseEntity.status(r.duplicada() ? HttpStatus.OK : HttpStatus.CREATED)
                .body(new IncidenciaRespuesta(i.getId(), i.getUuidCliente(), r.mesa(), i.getCategoria().name(),
                        i.getGravedad().name(), i.getDescripcion(), i.getEstado().name(), i.getRecibidaEn()));
    }

    @GetMapping("/mis-incidencias")
    public List<MiIncidencia> misIncidencias(@AuthenticationPrincipal Jwt token) {
        return incidencias.deUsuario(actual.de(token).getId());
    }

    @GetMapping("/coordinacion/incidencias")
    public List<IncidenciaListada> incidencias(@RequestParam(required = false) String estado,
                                               @RequestParam(required = false) String gravedad,
                                               @RequestParam(required = false) Long zona,
                                               @RequestParam(required = false) String concejo,
                                               @RequestParam(required = false) String mesa,
                                               @AuthenticationPrincipal Jwt token) {
        return incidencias.listar(new ServicioIncidencias.Filtro(estado, gravedad, zona, concejo, mesa), ambitos.de(token));
    }

    @PutMapping("/coordinacion/incidencias/{id}")
    public IncidenciaListada cambiar(@PathVariable Long id, @Valid @RequestBody IncidenciaCambio entrada,
                                     @AuthenticationPrincipal Jwt token) {
        return incidencias.cambiar(id, entrada, actual.de(token), ambitos.de(token));
    }

    @GetMapping("/coordinacion/cobertura")
    public List<MesaCobertura> cobertura(@RequestParam(required = false) Long zona,
                                         @RequestParam(required = false) String concejo,
                                         @RequestParam(required = false) String estado,
                                         @AuthenticationPrincipal Jwt token) {
        return cobertura.listar(zona, concejo, estado, ambitos.de(token));
    }
}
