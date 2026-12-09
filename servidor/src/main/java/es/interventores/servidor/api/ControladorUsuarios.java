package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.Perfil;
import es.interventores.servidor.servicio.ServicioAmbito;
import es.interventores.servidor.servicio.ServicioUsuarios;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

/** Gestión de usuarios (solo SCOPE_coordinacion, por el prefijo /coordinacion). */
@RestController
@RequestMapping("/coordinacion")
public class ControladorUsuarios {
    private final ServicioUsuarios usuarios;
    private final ServicioAmbito ambitos;

    public ControladorUsuarios(ServicioUsuarios usuarios, ServicioAmbito ambitos) {
        this.usuarios = usuarios;
        this.ambitos = ambitos;
    }

    @GetMapping("/usuarios")
    public PaginaUsuarios listar(@RequestParam(required = false) Perfil perfil,
                                 @RequestParam(required = false) String q,
                                 @RequestParam(required = false) String concejo,
                                 @RequestParam(defaultValue = "0") int page,
                                 @RequestParam(defaultValue = "25") int size,
                                 @AuthenticationPrincipal Jwt token) {
        return usuarios.listar(perfil, q, concejo, page, size, ambitos.de(token));
    }

    @GetMapping("/usuarios/{id}")
    public Usuario obtener(@PathVariable Long id, @AuthenticationPrincipal Jwt token) {
        return usuarios.obtener(id, ambitos.de(token));
    }

    @PostMapping("/usuarios")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioCreado crear(@Valid @RequestBody UsuarioNuevo entrada, @AuthenticationPrincipal Jwt token) {
        return usuarios.crear(entrada, ambitos.de(token));
    }

    @PutMapping("/usuarios/{id}")
    public Usuario modificar(@PathVariable Long id, @Valid @RequestBody UsuarioModificado entrada,
                             @AuthenticationPrincipal Jwt token) {
        return usuarios.modificar(id, entrada, ambitos.de(token));
    }

    @PutMapping("/usuarios/{id}/mesa")
    public Usuario asignarMesa(@PathVariable Long id, @RequestBody MesaEntrada entrada, @AuthenticationPrincipal Jwt token) {
        return usuarios.asignarMesa(id, entrada.mesa(), ambitos.de(token));
    }

    @PutMapping("/usuarios/{id}/mesas")
    public Usuario asignarMesas(@PathVariable Long id, @Valid @RequestBody MesasEntrada entrada,
                                @AuthenticationPrincipal Jwt token) {
        return usuarios.asignarMesas(id, entrada.mesas(), ambitos.de(token));
    }

    @PutMapping("/usuarios/{id}/concejos")
    public Usuario asignarConcejos(@PathVariable Long id, @Valid @RequestBody ConcejosEntrada entrada,
                                   @AuthenticationPrincipal Jwt token) {
        return usuarios.asignarConcejos(id, entrada.concejos(), ambitos.de(token));
    }

    /** Solo coordinación central: zonas de un coordinador de zona. */
    @PutMapping("/usuarios/{id}/zonas")
    public Usuario asignarZonas(@PathVariable Long id, @Valid @RequestBody ZonasEntrada entrada,
                                @AuthenticationPrincipal Jwt token) {
        return usuarios.asignarZonas(id, entrada.zonas(), ambitos.de(token));
    }

    @PostMapping("/usuarios/{id}/reenviar-password")
    public PasswordTemporal reenviarPassword(@PathVariable Long id, @AuthenticationPrincipal Jwt token) {
        return usuarios.reenviarPassword(id, ambitos.de(token));
    }

    @GetMapping("/concejos")
    public List<ConcejoResumen> concejos(@AuthenticationPrincipal Jwt token) {
        return usuarios.concejos(ambitos.de(token));
    }

    @GetMapping("/mesas")
    public List<MesaConAsignacion> mesas(@RequestParam(required = false) String concejo, @AuthenticationPrincipal Jwt token) {
        return usuarios.mesasConAsignacion(concejo, ambitos.de(token));
    }
}
