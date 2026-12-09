package es.interventores.servidor.dominio;

import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface EnvioRepository extends JpaRepository<Envio, Long> {

    Optional<Envio> findByUuidCliente(UUID uuidCliente);

    @Query("select coalesce(max(e.version), 0) from Envio e where e.mesa = ?1 and e.tipo = ?2")
    int ultimaVersion(Mesa mesa, TipoEnvio tipo);

    /** El dato vigente: la versión más alta de cada mesa y tipo. */
    @Query("""
            select e from Envio e join fetch e.mesa m join fetch m.circunscripcion
            where e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<Envio> vigentes();

    /** Ids de las mesas con algún envío de ese tipo (para las listas de pendientes). */
    @Query("select distinct e.mesa.id from Envio e where e.tipo = ?1")
    List<Long> mesasConDato(TipoEnvio tipo);

    /** Identificador del último envío guardado (0 si no hay): es la versión del panel de coordinación. */
    @Query("select coalesce(max(e.id), 0L) from Envio e")
    long maxId();

    /** Envíos vigentes sin entidades ni colecciones (una consulta). Los votos van en {@link #votosVigentes()}. */
    @Query("""
            select new es.interventores.servidor.dominio.EnvioVigente(e.id, e.mesa.id, e.tipo, e.version, e.votantes,
                e.votosBlancos, e.votosNulos, e.recibidoEn, e.interventor.coordinacion)
            from Envio e
            where e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<EnvioVigente> vigentesSinVotos();

    /** Votos por candidatura de los envíos vigentes: filas (id del envío, siglas, votos), en una sola consulta. */
    @Query("""
            select e.id, key(v), value(v) from Envio e join e.votosCandidaturas v
            where e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<Object[]> votosVigentes();

    /** ¿El dato vigente de la mesa y tipo lo envió coordinación? Vacío si aún no hay ningún envío. Una sola consulta. */
    @Query("""
            select e.interventor.coordinacion from Envio e where e.mesa = ?1 and e.tipo = ?2
            and e.version = (select max(e2.version) from Envio e2 where e2.mesa = ?1 and e2.tipo = ?2)
            """)
    Optional<Boolean> vigenteEsDeCoordinacion(Mesa mesa, TipoEnvio tipo);

    /** Envíos vigentes enviados por coordinación en esas mesas, sin votos (consulta de conjunto). */
    @Query("""
            select new es.interventores.servidor.dominio.EnvioVigente(e.id, e.mesa.id, e.tipo, e.version, e.votantes,
                e.votosBlancos, e.votosNulos, e.recibidoEn, e.interventor.coordinacion)
            from Envio e
            where e.mesa.id in ?1 and e.interventor.coordinacion = true
            and e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<EnvioVigente> vigentesDeCoordinacionSinVotos(Collection<Long> mesaIds);

    /** Votos de los envíos de {@link #vigentesDeCoordinacionSinVotos}: filas (id del envío, siglas, votos). */
    @Query("""
            select e.id, key(v), value(v) from Envio e join e.votosCandidaturas v
            where e.mesa.id in ?1 and e.interventor.coordinacion = true
            and e.version = (select max(e2.version) from Envio e2 where e2.mesa = e.mesa and e2.tipo = e.tipo)
            """)
    List<Object[]> votosVigentesDeCoordinacion(Collection<Long> mesaIds);

    /** Lo que coordinación tiene fijado en esas mesas, con votos, en dos consultas de conjunto. */
    default List<EnvioVigente> vigentesDeCoordinacion(Collection<Long> mesaIds) {
        if (mesaIds.isEmpty()) return List.of();
        List<EnvioVigente> lista = vigentesDeCoordinacionSinVotos(mesaIds);
        Map<Long, EnvioVigente> porId = new HashMap<>();
        for (EnvioVigente e : lista) porId.put(e.id(), e);
        for (Object[] fila : votosVigentesDeCoordinacion(mesaIds)) {
            EnvioVigente e = porId.get((Long) fila[0]);
            if (e != null) e.votos().put((String) fila[1], (Integer) fila[2]);
        }
        return lista;
    }

    /** Los envíos vigentes con sus votos, en dos consultas de conjunto (en vez de una por envío). */
    default List<EnvioVigente> vigentesCompletos() {
        List<EnvioVigente> lista = vigentesSinVotos();
        Map<Long, EnvioVigente> porId = new HashMap<>();
        for (EnvioVigente e : lista) porId.put(e.id(), e);
        for (Object[] fila : votosVigentes()) {
            EnvioVigente e = porId.get((Long) fila[0]);
            if (e != null) e.votos().put((String) fila[1], (Integer) fila[2]);
        }
        return lista;
    }
}
