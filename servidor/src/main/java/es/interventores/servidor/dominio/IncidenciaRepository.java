package es.interventores.servidor.dominio;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface IncidenciaRepository extends JpaRepository<Incidencia, Long> {

    Optional<Incidencia> findByUuidCliente(UUID uuidCliente);

    /** Incidencias de un usuario con su mesa, las más recientes primero. */
    @Query("select i from Incidencia i join fetch i.mesa where i.interventor.id = ?1 order by i.recibidaEn desc, i.id desc")
    List<Incidencia> deUsuario(Long interventorId);

    /** Todas con mesa y autor (una consulta). El filtro y el orden se hacen en el servicio. */
    @Query("select i from Incidencia i join fetch i.mesa join fetch i.interventor")
    List<Incidencia> todas();

    /** Incidencias por mesa, estado y gravedad: filas (id de la mesa, estado, gravedad, cantidad). */
    @Query("select i.mesa.id, i.estado, i.gravedad, count(i) from Incidencia i group by i.mesa.id, i.estado, i.gravedad")
    List<Object[]> contarPorMesa();

    /** Notas e historial de unas incidencias, en orden cronológico. */
    @Query("""
            select h from IncidenciaHistorial h join fetch h.usuario
            where h.incidencia.id in ?1 order by h.en, h.id
            """)
    List<IncidenciaHistorial> historial(Collection<Long> incidenciaIds);
}
