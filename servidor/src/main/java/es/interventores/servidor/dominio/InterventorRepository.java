package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface InterventorRepository extends JpaRepository<Interventor, Long> {
    Optional<Interventor> findByUsuario(String usuario);

    /** Si la mesa está asignada al interventor: una sola consulta, sin cargar su colección de mesas. */
    @Query("select count(m) > 0 from Interventor i join i.mesas m where i.id = ?1 and m.id = ?2")
    boolean tieneAsignada(Long interventorId, Long mesaId);
}
