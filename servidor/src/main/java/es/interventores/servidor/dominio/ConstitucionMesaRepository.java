package es.interventores.servidor.dominio;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ConstitucionMesaRepository extends JpaRepository<ConstitucionMesa, Long> {

    Optional<ConstitucionMesa> findByUuidCliente(UUID uuidCliente);

    /** Versión para el panel: id de la última constitución recibida (0 si no hay). */
    @Query("select coalesce(max(c.id), 0L) from ConstitucionMesa c")
    long maxId();

    /** La vigente (la última recibida) de una mesa, si hay. */
    @Query("""
            select c from ConstitucionMesa c where c.mesa.id = ?1
            and c.id = (select max(c2.id) from ConstitucionMesa c2 where c2.mesa.id = ?1)
            """)
    Optional<ConstitucionMesa> vigente(Long mesaId);

    /** Las vigentes de todas las mesas (una consulta de conjunto). */
    @Query("""
            select c from ConstitucionMesa c join fetch c.mesa
            where c.id = (select max(c2.id) from ConstitucionMesa c2 where c2.mesa = c.mesa)
            """)
    List<ConstitucionMesa> vigentes();

    /** Las vigentes de unas mesas (una consulta de conjunto). */
    @Query("""
            select c from ConstitucionMesa c join fetch c.mesa
            where c.mesa.id in ?1
            and c.id = (select max(c2.id) from ConstitucionMesa c2 where c2.mesa = c.mesa)
            """)
    List<ConstitucionMesa> vigentesDe(Collection<Long> mesaIds);

    /** Ids de las mesas con alguna constitución (para "pendientes"). */
    @Query("select distinct c.mesa.id from ConstitucionMesa c")
    List<Long> mesasConDato();
}
