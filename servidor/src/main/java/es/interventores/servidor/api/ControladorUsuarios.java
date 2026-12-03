package es.interventores.servidor.api;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.Perfil;
import es.interventores.servidor.servicio.ServicioUsuarios;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

/** Gestión de usuarios (solo SCOPE_coordinacion, por el prefijo /coordinacion). */
@RestController
@RequestMapping("/coordinacion")
public class ControladorUsuarios {
    private final ServicioUsuarios usuarios;

    public ControladorUsuarios(ServicioUsuarios usuarios) {
        this.usuarios = usuarios;
    }

    @GetMapping("/usuarios")
    public PaginaUsuarios listar(@RequestParam(required = false) Perfil perfil,
                                 @RequestParam(required = false) String q,
                                 @RequestParam(required = false) String concejo,
                                 @RequestParam(defaultValue = "0") int page,
                                 @RequestParam(defaultValue = "25") int size) {
        return usuarios.listar(perfil, q, concejo, page, size);
    }

    @GetMapping("/usuarios/{id}")
    public Usuario obtener(@PathVariable Long id) {
        return usuarios.obtener(id);
    }

    @PostMapping("/usuarios")
    @ResponseStatus(HttpStatus.CREATED)
    public UsuarioCreado crear(@Valid @RequestBody UsuarioNuevo entrada) {
        return usuarios.crear(entrada);
    }

    @PutMapping("/usuarios/{id}")
    public Usuario modificar(@PathVariable Long id, @Valid @RequestBody UsuarioModificado entrada) {
        return usuarios.modificar(id, entrada);
    }

    @PutMapping("/usuarios/{id}/mesa")
    public Usuario asignarMesa(@PathVariable Long id, @RequestBody MesaEntrada entrada) {
        return usuarios.asignarMesa(id, entrada.mesa());
    }

    @PutMapping("/usuarios/{id}/mesas")
    public Usuario asignarMesas(@PathVariable Long id, @Valid @RequestBody MesasEntrada entrada) {
        return usuarios.asignarMesas(id, entrada.mesas());
    }

    @PutMapping("/usuarios/{id}/concejos")
    public Usuario asignarConcejos(@PathVariable Long id, @Valid @RequestBody ConcejosEntrada entrada) {
        return usuarios.asignarConcejos(id, entrada.concejos());
    }

    @PostMapping("/usuarios/{id}/reenviar-password")
    public PasswordTemporal reenviarPassword(@PathVariable Long id) {
        return usuarios.reenviarPassword(id);
    }

    @GetMapping("/concejos")
    public List<ConcejoResumen> concejos() {
        return usuarios.concejos();
    }

    @GetMapping("/mesas")
    public List<MesaConAsignacion> mesas(@RequestParam(required = false) String concejo) {
        return usuarios.mesasConAsignacion(concejo);
    }
}
