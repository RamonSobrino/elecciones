package es.interventores.servidor.dominio;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ParticipacionReferenciaRepository extends JpaRepository<ParticipacionReferencia, Long> {
    /** Filas con su concejo (si lo tienen: las de ámbito Asturias no) en una consulta. */
    @Query("select p from ParticipacionReferencia p left join fetch p.concejo")
    List<ParticipacionReferencia> todas();
}
