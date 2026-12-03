package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface MesaRepository extends JpaRepository<Mesa, Long> {
    Optional<Mesa> findByCodigo(String codigo);

    /** Bloquea la fila de la mesa hasta el fin de la transacción: los envíos de una misma mesa se numeran en fila. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from Mesa m where m.codigo = ?1")
    Optional<Mesa> findByCodigoParaActualizar(String codigo);

    /** Todas las mesas con su circunscripción en una sola consulta. */
    @Query("select m from Mesa m join fetch m.circunscripcion")
    List<Mesa> todasConCircunscripcion();

    /** Mesas de varios concejos (por nombre) con su circunscripción, en una sola consulta. */
    @Query("select m from Mesa m join fetch m.circunscripcion where m.concejo in ?1")
    List<Mesa> deConcejos(java.util.Collection<String> nombresConcejo);

    List<Mesa> findByCodigoIn(java.util.Collection<String> codigos);

    /** Circunscripción y número de mesas de cada concejo: filas (concejo, circunscripción, mesas). */
    @Query("select m.concejo, m.circunscripcion.nombre, count(m) from Mesa m group by m.concejo, m.circunscripcion.nombre")
    List<Object[]> resumenPorConcejo();
}
