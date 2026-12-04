package es.interventores.servidor.dominio;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ConcejoRepository extends JpaRepository<Concejo, Long> {
    Optional<Concejo> findByIne(String ine);

    Optional<Concejo> findByNombre(String nombre);

    List<Concejo> findByIneIn(Collection<String> ines);
}
