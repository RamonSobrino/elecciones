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
}
