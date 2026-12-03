package es.interventores.servidor.servicio;

import java.util.*;

/** Reparto de escaños por la ley D'Hondt con barrera mínima sobre votos válidos. */
public final class Dhondt {
    private Dhondt() {}

    /** Candidatura y el cociente con el que obtuvo su último escaño. */
    public record Ultimo(String siglas, double cociente) {}

    /** Candidatura que sería la siguiente en obtener escaño y los votos que le faltan para quitárselo al último. */
    public record Siguiente(String siglas, double cociente, long votosQueFaltan) {}

    /**
     * Reparto con su detalle. {@code ultimoEscano} es null si no se repartió ningún escaño; {@code siguiente}
     * es null si no hay otra candidatura (distinta de la del último escaño) que supere la barrera.
     */
    public record Detalle(Map<String, Integer> escanos, long validos, long votosBarrera,
                          List<String> superanBarrera, Ultimo ultimoEscano, Siguiente siguiente) {}

    /**
     * @param votos       votos de cada candidatura en la circunscripción
     * @param blancos     votos en blanco (cuentan como válidos para la barrera)
     * @param escanos     escaños a repartir
     * @param barrera     porcentaje mínimo de votos válidos, p. ej. 3.0
     */
    public static Map<String, Integer> repartir(Map<String, Integer> votos, int blancos, int escanos, double barrera) {
        return detalle(votos, blancos, escanos, barrera).escanos();
    }

    /** Igual que {@link #repartir} pero devuelve también el detalle: barrera, último escaño y siguiente candidatura. */
    public static Detalle detalle(Map<String, Integer> votos, int blancos, int escanos, double barrera) {
        long validos = votos.values().stream().mapToLong(Integer::longValue).sum() + blancos;
        Map<String, Integer> resultado = new TreeMap<>();
        votos.keySet().forEach(s -> resultado.put(s, 0));
        long votosBarrera = (long) Math.ceil(validos * barrera / 100.0 - 1e-9);
        if (validos == 0) return new Detalle(resultado, 0, 0, List.of(), null, null);

        List<String> entran = votos.entrySet().stream()
                .filter(v -> v.getValue() > 0 && v.getValue() * 100.0 / validos >= barrera)
                .map(Map.Entry::getKey).toList();
        String ultimo = null;
        int escanosUltimo = 0; // escaños que tenía el último antes de recibir el último escaño
        for (int i = 0; i < escanos && !entran.isEmpty(); i++) {
            String mejor = mejorCandidatura(entran, votos, resultado, null);
            escanosUltimo = resultado.get(mejor);
            ultimo = mejor;
            resultado.merge(mejor, 1, Integer::sum);
        }
        if (ultimo == null) return new Detalle(resultado, validos, votosBarrera, entran, null, null);

        Ultimo ult = new Ultimo(ultimo, (double) votos.get(ultimo) / (escanosUltimo + 1));
        Siguiente sig = null;
        String otro = mejorCandidatura(entran, votos, resultado, ultimo);
        if (otro != null) {
            int escSig = resultado.get(otro);
            // Votos que debería sumar para que votos/(escSig+1) supere el cociente del último (aritmética entera).
            long exacto = Math.floorDiv((long) votos.get(ultimo) * (escSig + 1), escanosUltimo + 1L);
            long faltan = Math.max(1, exacto - votos.get(otro) + 1);
            sig = new Siguiente(otro, (double) votos.get(otro) / (escSig + 1), faltan);
        }
        return new Detalle(resultado, validos, votosBarrera, entran, ult, sig);
    }

    /** Candidatura con mayor cociente votos/(escaños+1); el empate lo gana la de más votos. */
    private static String mejorCandidatura(List<String> entran, Map<String, Integer> votos,
                                           Map<String, Integer> resultado, String excluida) {
        String mejor = null;
        double mejorCociente = -1;
        for (String s : entran) {
            if (s.equals(excluida)) continue;
            double cociente = (double) votos.get(s) / (resultado.get(s) + 1);
            // Empate: se lo lleva la candidatura con más votos totales.
            if (cociente > mejorCociente || (cociente == mejorCociente && votos.get(s) > votos.get(mejor))) {
                mejor = s;
                mejorCociente = cociente;
            }
        }
        return mejor;
    }
}
