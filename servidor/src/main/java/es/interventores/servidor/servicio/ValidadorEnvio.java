package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.TipoEnvio;
import java.util.*;
import org.springframework.stereotype.Component;

/**
 * Reglas de coherencia de los datos de una mesa. La app comprueba lo mismo antes de enviar,
 * pero el servidor tiene la última palabra.
 */
@Component
public class ValidadorEnvio {

    public List<String> validar(EnvioEntrada e, int censo, Set<String> siglasValidas) {
        List<String> errores = new ArrayList<>();

        if (e.votantes() > censo) {
            errores.add("Los votantes (%d) superan el censo de la mesa (%d).".formatted(e.votantes(), censo));
        }

        if (e.tipo() != TipoEnvio.ESCRUTINIO) {
            boolean traeVotos = (e.votosCandidaturas() != null && !e.votosCandidaturas().isEmpty())
                    || e.votosBlancos() != null || e.votosNulos() != null;
            if (traeVotos) errores.add("Un dato de participación solo lleva el número de votantes.");
            return errores;
        }

        if (e.votosBlancos() == null || e.votosNulos() == null || e.votosCandidaturas() == null) {
            errores.add("El escrutinio necesita votos en blanco, nulos y de cada candidatura.");
            return errores;
        }

        Map<String, Integer> votos = e.votosCandidaturas();
        Set<String> desconocidas = new TreeSet<>(votos.keySet());
        desconocidas.removeAll(siglasValidas);
        if (!desconocidas.isEmpty()) {
            errores.add("Candidaturas desconocidas: " + String.join(", ", desconocidas) + ".");
        }
        Set<String> faltan = new TreeSet<>(siglasValidas);
        faltan.removeAll(votos.keySet());
        if (!faltan.isEmpty()) {
            errores.add("Faltan votos de: " + String.join(", ", faltan) + " (pon 0 si no tienen votos).");
        }
        List<String> negativos = votos.entrySet().stream()
                .filter(v -> v.getValue() == null || v.getValue() < 0).map(Map.Entry::getKey).sorted().toList();
        if (!negativos.isEmpty()) {
            errores.add("Votos vacíos o negativos en: " + String.join(", ", negativos) + ".");
            return errores;
        }

        int candidaturas = votos.values().stream().mapToInt(Integer::intValue).sum();
        int emitidos = candidaturas + e.votosBlancos() + e.votosNulos();
        if (emitidos != e.votantes()) {
            errores.add(("Las sumas no cuadran: candidaturas (%d) + blancos (%d) + nulos (%d) = %d, "
                    + "pero los votantes son %d.").formatted(candidaturas, e.votosBlancos(), e.votosNulos(),
                    emitidos, e.votantes()));
        }
        return errores;
    }
}
