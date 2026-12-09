package es.interventores.servidor.dominio;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface IncidenciaHistorialRepository extends JpaRepository<IncidenciaHistorial, Long> {
    /** Versión para el panel: id del último cambio de incidencia (0 si no hay). */
    @Query("select coalesce(max(h.id), 0L) from IncidenciaHistorial h")
    long maxId();
}
