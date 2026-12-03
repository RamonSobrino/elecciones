package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.Candidatura;
import es.interventores.servidor.dominio.CandidaturaRepository;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/**
 * Siglas de las candidaturas en memoria. Las candidaturas son datos estáticos durante la jornada y se consultaban
 * en cada envío; aquí se cargan de una vez, la primera vez que se piden, y se comparten entre hilos.
 * Quien cargue o cambie candidaturas (DatosPrueba, DatosDemo) debe llamar a {@link #invalidar()}.
 */
@Component
public class CacheCandidaturas {
    private record Datos(Set<String> autonomicas, Map<String, Set<String>> municipalesPorConcejo) {}

    private final CandidaturaRepository candidaturas;
    private volatile Datos datos;

    public CacheCandidaturas(CandidaturaRepository candidaturas) {
        this.candidaturas = candidaturas;
    }

    /** Siglas de las candidaturas autonómicas. */
    public Set<String> autonomicas() {
        return datos().autonomicas();
    }

    /** Siglas de las candidaturas municipales del concejo (por su nombre); vacío si no tiene. */
    public Set<String> municipalesDe(String concejo) {
        return datos().municipalesPorConcejo().getOrDefault(concejo, Set.of());
    }

    /** Descarta lo cargado: la próxima consulta vuelve a leer la base de datos. */
    public synchronized void invalidar() {
        datos = null;
    }

    private Datos datos() {
        Datos d = datos;
        if (d != null) return d;
        synchronized (this) {
            if (datos != null) return datos;
            Set<String> autonomicas = candidaturas.autonomicas().stream().map(Candidatura::getSiglas)
                    .collect(Collectors.toUnmodifiableSet());
            Map<String, Set<String>> municipales = new HashMap<>();
            for (Candidatura c : candidaturas.todasMunicipales()) {
                municipales.computeIfAbsent(c.getConcejo().getNombre(), k -> new java.util.HashSet<>()).add(c.getSiglas());
            }
            municipales.replaceAll((k, v) -> Set.copyOf(v));
            d = new Datos(autonomicas, Map.copyOf(municipales));
            // Sin candidaturas aún (base vacía, datos sin cargar): no se guarda, para no fijar un vacío.
            if (!autonomicas.isEmpty()) datos = d;
            return d;
        }
    }
}
