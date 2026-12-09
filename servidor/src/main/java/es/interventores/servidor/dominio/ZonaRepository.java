package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface ZonaRepository extends JpaRepository<Zona, Long> {
    Optional<Zona> findByCodigo(String codigo);

    Optional<Zona> findByNombre(String nombre);

    List<Zona> findAllByOrderByOrdenAscNombreAsc();

    /** Zonas de un coordinador: una consulta. */
    @Query("select z from Interventor i join i.zonas z where i.id = ?1 order by z.orden, z.nombre")
    List<Zona> deCoordinador(Long interventorId);

    /** Coordinadores de zona activos o no, por zona: filas (id de la zona, usuario). Una consulta de conjunto. */
    @Query("select z.id, i from Interventor i join i.zonas z order by i.nombre")
    List<Object[]> coordinadoresPorZona();

    @Modifying
    @Query(value = "delete from coordinador_zona where zona_id = ?1", nativeQuery = true)
    void quitarCoordinadores(Long zonaId);
}
