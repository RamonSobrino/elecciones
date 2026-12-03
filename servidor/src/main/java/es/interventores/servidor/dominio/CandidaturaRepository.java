package es.interventores.servidor.dominio;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CandidaturaRepository extends JpaRepository<Candidatura, Long> {
    /** Candidaturas autonómicas, por orden. */
    List<Candidatura> findByEleccionOrderByOrdenAscSiglasAsc(Eleccion eleccion);

    default List<Candidatura> autonomicas() {
        return findByEleccionOrderByOrdenAscSiglasAsc(Eleccion.AUTONOMICA);
    }

    /** Candidaturas municipales de todos los concejos, con su concejo cargado. */
    @Query("select c from Candidatura c join fetch c.concejo where c.eleccion = es.interventores.servidor.dominio.Eleccion.MUNICIPAL "
            + "order by c.orden, c.siglas")
    List<Candidatura> todasMunicipales();

    /** Candidaturas municipales de un concejo por su nombre (el de {@code Mesa.concejo}). */
    @Query("select c from Candidatura c join c.concejo k where c.eleccion = es.interventores.servidor.dominio.Eleccion.MUNICIPAL "
            + "and k.nombre = ?1 order by c.orden, c.siglas")
    List<Candidatura> municipalesDe(String concejo);
}
