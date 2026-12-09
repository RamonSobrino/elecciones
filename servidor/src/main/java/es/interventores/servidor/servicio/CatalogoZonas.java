package es.interventores.servidor.servicio;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

/** Zonas por defecto (Juntas Electorales de Zona): {@code zonas/juntas-electorales-zona-asturias.csv}. */
public final class CatalogoZonas {
    public static final String RECURSO = "zonas/juntas-electorales-zona-asturias.csv";

    private CatalogoZonas() {}

    /**
     * Fila del CSV; {@code orden} es el número del código (JEZ-07 -> 7) o, si el código no acaba en número, la
     * posición de la zona en el fichero.
     */
    public record Fila(String ine, String codigo, String nombre, int orden) {}

    private static int orden(String codigo, int posicion) {
        int i = codigo.lastIndexOf('-');
        if (i >= 0) {
            try {
                return Integer.parseInt(codigo.substring(i + 1));
            } catch (NumberFormatException ignorada) {
                // se usa la posición
            }
        }
        return posicion;
    }

    public static List<Fila> leer() {
        return leer(new ClassPathResource(RECURSO));
    }

    /** Lee {@code ine;zona_codigo;zona_nombre} (con cabecera). Si el fichero no existe devuelve una lista vacía. */
    public static List<Fila> leer(Resource recurso) {
        List<Fila> filas = new ArrayList<>();
        if (!recurso.exists()) return filas;
        List<String> codigos = new ArrayList<>();
        try (BufferedReader r = new BufferedReader(new InputStreamReader(recurso.getInputStream(), StandardCharsets.UTF_8))) {
            r.readLine();
            String linea;
            while ((linea = r.readLine()) != null) {
                if (linea.isBlank()) continue;
                String[] p = linea.trim().split(";", -1);
                if (p.length < 3) continue;
                if (!codigos.contains(p[1])) codigos.add(p[1]);
                filas.add(new Fila(p[0], p[1], p[2], orden(p[1], codigos.indexOf(p[1]) + 1)));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo leer " + recurso, e);
        }
        return filas;
    }
}
