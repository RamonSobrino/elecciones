package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Calcula el {@link AmbitoCoordinacion} de un usuario leyendo sus zonas de la base de datos, con una caché corta
 * (5 s) que se invalida al editar zonas o usuarios.
 */
@Service
public class ServicioAmbito {
    static final long TTL_MS = 5_000;

    private record Entrada(AmbitoCoordinacion ambito, long caduca) {}

    private final InterventorRepository usuarios;
    private final ZonaRepository zonas;
    private final ConcejoRepository concejos;
    private final TransactionTemplate tx;
    private final LongSupplier reloj;
    private final ConcurrentHashMap<Long, Entrada> cache = new ConcurrentHashMap<>();

    @org.springframework.beans.factory.annotation.Autowired
    public ServicioAmbito(InterventorRepository usuarios, ZonaRepository zonas, ConcejoRepository concejos,
                          TransactionTemplate tx) {
        this(usuarios, zonas, concejos, tx, System::currentTimeMillis);
    }

    ServicioAmbito(InterventorRepository usuarios, ZonaRepository zonas, ConcejoRepository concejos,
                   TransactionTemplate tx, LongSupplier reloj) {
        this.usuarios = usuarios;
        this.zonas = zonas;
        this.concejos = concejos;
        this.tx = tx;
        this.reloj = reloj;
    }

    /** Ámbito del usuario del token; 401 si ya no existe o está dado de baja. */
    public AmbitoCoordinacion de(Jwt token) {
        Long id = Long.valueOf(token.getSubject());
        Entrada e = cache.get(id);
        if (e != null && e.caduca() > reloj.getAsLong()) return e.ambito();
        Interventor u = usuarios.findById(id).filter(Interventor::isActivo)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.UNAUTHORIZED, "Usuario dado de baja"));
        return de(u);
    }

    /** Ámbito de un usuario ya cargado (lo usan los servicios que reciben al interventor). */
    public AmbitoCoordinacion de(Interventor u) {
        if (u.getPerfil() == Perfil.COORDINACION) return AmbitoCoordinacion.central();
        if (u.getPerfil() != Perfil.COORDINADOR_ZONA) return AmbitoCoordinacion.vacio();
        Entrada e = cache.get(u.getId());
        if (e != null && e.caduca() > reloj.getAsLong()) return e.ambito();
        AmbitoCoordinacion a = cargar(u.getId());
        cache.put(u.getId(), new Entrada(a, reloj.getAsLong() + TTL_MS));
        return a;
    }

    private AmbitoCoordinacion cargar(Long id) {
        return tx.execute(s -> {
            List<Zona> suyas = zonas.deCoordinador(id);
            Set<Long> zonaIds = new HashSet<>();
            suyas.forEach(z -> zonaIds.add(z.getId()));
            Set<Long> ids = new HashSet<>();
            Set<String> nombres = new HashSet<>();
            if (!zonaIds.isEmpty()) {
                for (Concejo c : concejos.deZonas(zonaIds)) {
                    ids.add(c.getId());
                    nombres.add(c.getNombre());
                }
            }
            return new AmbitoCoordinacion(false, Set.copyOf(zonaIds), Set.copyOf(ids), Set.copyOf(nombres));
        });
    }

    /** Se llama al editar zonas, concejos de zonas o usuarios. */
    public void invalidar() {
        cache.clear();
    }
}
