package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ActaFotoRepository extends JpaRepository<ActaFoto, Long>,
        org.springframework.data.jpa.repository.JpaSpecificationExecutor<ActaFoto> {

    Optional<ActaFoto> findByUuidCliente(UUID uuidCliente);

    /** Fotos ya subidas por un usuario para una mesa y tipo (el límite es por mesa, tipo y usuario). */
    @Query("select count(a) from ActaFoto a where a.mesa.id = ?1 and a.tipo = ?2 and a.interventor.id = ?3")
    long contar(Long mesaId, TipoDocumento tipo, Long interventorId);

    /** Fotos de una incidencia. */
    @Query("select count(a) from ActaFoto a where a.incidenciaId = ?1")
    long contarDeIncidencia(Long incidenciaId);

    /** Fotos por incidencia: filas (id de la incidencia, cantidad). Una consulta de conjunto. */
    @Query("select a.incidenciaId, count(a) from ActaFoto a where a.incidenciaId is not null group by a.incidenciaId")
    List<Object[]> contarPorIncidencia();

    /** Versión de las fotos para el panel: el id de la última (0 si no hay). */
    @Query("select coalesce(max(a.id), 0L) from ActaFoto a")
    long maxId();

    /** Fotos por mesa y tipo de todo el servidor: filas (id de la mesa, tipo, cantidad). Una consulta de conjunto. */
    @Query("select a.mesa.id, a.tipo, count(a) from ActaFoto a group by a.mesa.id, a.tipo")
    List<Object[]> contarPorMesaYTipo();

    /** Fotos subidas por un usuario por mesa y tipo: filas (id de la mesa, tipo, cantidad). Una consulta de conjunto. */
    @Query("select a.mesa.id, a.tipo, count(a) from ActaFoto a where a.interventor.id = ?1 group by a.mesa.id, a.tipo")
    List<Object[]> contarDeUsuario(Long interventorId);

    /** Fotos de una mesa con su autor (una consulta), por tipo y recepción. */
    @Query("""
            select a from ActaFoto a join fetch a.mesa join fetch a.interventor
            where a.mesa.codigo = ?1 order by a.tipo, a.recibidaEn, a.id
            """)
    List<ActaFoto> deMesa(String codigoMesa);

    /** Todas las fotos, por tipo y recepción. */
    @Query("select a from ActaFoto a join fetch a.mesa join fetch a.interventor order by a.tipo, a.recibidaEn, a.id")
    List<ActaFoto> todas();
}
