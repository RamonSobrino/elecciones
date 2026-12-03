package es.interventores.servidor.servicio;

import java.util.*;

/** Reparto de escaños por la ley D'Hondt con barrera mínima sobre votos válidos. */
public final class Dhondt {
    private Dhondt() {}

    /**
     * @param votos       votos de cada candidatura en la circunscripción
     * @param blancos     votos en blanco (cuentan como válidos para la barrera)
     * @param escanos     escaños a repartir
     * @param barrera     porcentaje mínimo de votos válidos, p. ej. 3.0
     */
    public static Map<String, Integer> repartir(Map<String, Integer> votos, int blancos, int escanos, double barrera) {
        long validos = votos.values().stream().mapToLong(Integer::longValue).sum() + blancos;
        Map<String, Integer> resultado = new TreeMap<>();
        votos.keySet().forEach(s -> resultado.put(s, 0));
        if (validos == 0) return resultado;

        List<String> entran = votos.entrySet().stream()
                .filter(v -> v.getValue() > 0 && v.getValue() * 100.0 / validos >= barrera)
                .map(Map.Entry::getKey).toList();
        for (int i = 0; i < escanos && !entran.isEmpty(); i++) {
            String mejor = null;
            double mejorCociente = -1;
            for (String s : entran) {
                double cociente = (double) votos.get(s) / (resultado.get(s) + 1);
                // Empate: se lo lleva la candidatura con más votos totales.
                if (cociente > mejorCociente || (cociente == mejorCociente && votos.get(s) > votos.get(mejor))) {
                    mejor = s;
                    mejorCociente = cociente;
                }
            }
            resultado.merge(mejor, 1, Integer::sum);
        }
        return resultado;
    }
}
