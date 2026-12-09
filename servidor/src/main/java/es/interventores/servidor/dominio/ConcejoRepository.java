package es.interventores.servidor.dominio;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ConcejoRepository extends JpaRepository<Concejo, Long> {
    Optional<Concejo> findByIne(String ine);

    Optional<Concejo> findByNombre(String nombre);

    List<Concejo> findByIneIn(Collection<String> ines);

    /** Todos los concejos con su zona (si tienen) en una consulta. */
    @Query("select c from Concejo c left join fetch c.zona")
    List<Concejo> todosConZona();

    /** Concejos de unas zonas. */
    @Query("select c from Concejo c where c.zona.id in ?1")
    List<Concejo> deZonas(Collection<Long> zonaIds);

    @Query("select count(c) from Concejo c where c.zona.id = ?1")
    long contarDeZona(Long zonaId);
}
