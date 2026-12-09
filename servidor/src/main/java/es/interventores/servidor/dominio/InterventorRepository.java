package es.interventores.servidor.dominio;

import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

public interface InterventorRepository extends JpaRepository<Interventor, Long>, JpaSpecificationExecutor<Interventor> {
    Optional<Interventor> findByUsuario(String usuario);

    boolean existsByUsuario(String usuario);

    /** Si la mesa está asignada al interventor: una sola consulta, sin cargar su colección de mesas. */
    @Query("select count(m) > 0 from Interventor i join i.mesas m where i.id = ?1 and m.id = ?2")
    boolean tieneAsignada(Long interventorId, Long mesaId);

    /** Si el concejo (por nombre, como lo guarda la mesa) está entre los de un apoderado. Una sola consulta. */
    @Query("select count(c) > 0 from Interventor i join i.concejos c where i.id = ?1 and c.nombre = ?2")
    boolean tieneConcejo(Long interventorId, String nombreConcejo);

    /** Interventores activos con su mesa: filas (id de la mesa, interventor). Una consulta de conjunto. */
    @Query("select m.id, i from Interventor i join i.mesas m where i.activo = true")
    List<Object[]> activosPorMesa();

    /** Interventores activos con mesa en un concejo (por nombre): filas (id de la mesa, interventor). */
    @Query("select m.id, i from Interventor i join i.mesas m where i.activo = true and m.concejo = ?1")
    List<Object[]> activosPorMesaDeConcejo(String nombreConcejo);

    /** Apoderados activos con su concejo: filas (nombre del concejo, apoderado). */
    @Query("select c.nombre, i from Interventor i join i.concejos c where i.activo = true and i.perfil = es.interventores.servidor.dominio.Perfil.APODERADO")
    List<Object[]> apoderadosActivosPorConcejo();

    /** Ids de los interventores con alguna mesa en un concejo (por nombre). */
    @Query("select i.id from Interventor i join i.mesas m where m.concejo = ?1")
    List<Long> idsInterventoresDeConcejo(String nombreConcejo);

    /** Ids de los apoderados de un concejo (por ine). */
    @Query("select i.id from Interventor i join i.concejos c where c.ine = ?1")
    List<Long> idsApoderadosDeConcejo(String ine);

    /** Registra el último login correcto (sin cargar el usuario). */
    @Transactional
    @Modifying
    @Query("update Interventor i set i.ultimoAcceso = ?2 where i.id = ?1")
    void registrarAcceso(Long id, java.time.OffsetDateTime cuando);

    /** Último acceso de cualquier usuario (null si nadie ha entrado): forma parte de la versión del panel. */
    @Query("select max(i.ultimoAcceso) from Interventor i")
    java.time.OffsetDateTime maxUltimoAcceso();

    /** Interventores activos con mesa: filas (id de la mesa, último acceso). Una consulta de conjunto, sin entidades. */
    @Query("select m.id, i.ultimoAcceso from Interventor i join i.mesas m where i.activo = true")
    List<Object[]> accesosActivosPorMesa();

    /** Nombres de los concejos que tienen algún apoderado activo. */
    @Query("select distinct c.nombre from Interventor i join i.concejos c where i.activo = true and i.perfil = es.interventores.servidor.dominio.Perfil.APODERADO")
    List<String> concejosConApoderado();

    /** Ids de los interventores con mesa en alguno de esos concejos (por nombre). */
    @Query("select distinct i.id from Interventor i join i.mesas m where m.concejo in ?1")
    List<Long> idsInterventoresDeConcejos(java.util.Collection<String> nombresConcejo);

    /** Ids de los apoderados de alguno de esos concejos (por id). */
    @Query("select distinct i.id from Interventor i join i.concejos c where c.id in ?1")
    List<Long> idsApoderadosDeConcejos(java.util.Collection<Long> concejoIds);
}
