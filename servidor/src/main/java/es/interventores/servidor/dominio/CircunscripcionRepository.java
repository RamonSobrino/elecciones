package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CircunscripcionRepository extends JpaRepository<Circunscripcion, Long> {
    Optional<Circunscripcion> findByNombre(String nombre);
}
