package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InterventorRepository extends JpaRepository<Interventor, Long> {
    Optional<Interventor> findByUsuario(String usuario);
}
