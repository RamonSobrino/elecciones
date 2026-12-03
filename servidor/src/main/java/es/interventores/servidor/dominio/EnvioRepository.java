package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EnvioRepository extends JpaRepository<Envio, Long> {

    Optional<Envio> findByUuidCliente(UUID uuidCliente);

    @Query("select coalesce(max(e.version), 0) from Envio e where e.mesa = ?1 and e.tipo = ?2")
    int ultimaVersion(Mesa mesa, TipoEnvio tipo);

    /** El dato vigente: la versión más alta de cada mesa y tipo. */
    @Query("""
            select e from Envio e join fetch e.mesa m join fetch m.circunscripcion
            where e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<Envio> vigentes();

    /** Identificador del último envío guardado (0 si no hay): es la versión del panel de coordinación. */
    @Query("select coalesce(max(e.id), 0L) from Envio e")
    long maxId();
}
