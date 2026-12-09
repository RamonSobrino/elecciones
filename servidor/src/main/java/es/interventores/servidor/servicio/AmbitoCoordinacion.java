package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.Mesa;
import java.util.Set;
import java.util.TreeSet;
import org.springframework.http.HttpStatus;

/**
 * Qué puede ver y gestionar un usuario de coordinación: todo (coordinación central) o los concejos de sus zonas
 * (coordinador de zona). Se lee de la base de datos (las zonas son editables), no del token.
 */
public record AmbitoCoordinacion(boolean todas, Set<Long> zonaIds, Set<Long> concejoIds, Set<String> concejoNombres) {
    public static final String FUERA_DE_ZONA = "Fuera de tu zona";

    public static AmbitoCoordinacion central() {
        return new AmbitoCoordinacion(true, Set.of(), Set.of(), Set.of());
    }

    /** Ámbito sin ningún concejo (perfil que no es de coordinación o coordinador de zona sin zonas). */
    public static AmbitoCoordinacion vacio() {
        return new AmbitoCoordinacion(false, Set.of(), Set.of(), Set.of());
    }

    public boolean permiteConcejo(String nombreConcejo) {
        return todas || concejoNombres.contains(nombreConcejo);
    }

    public boolean permiteConcejoId(Long concejoId) {
        return todas || concejoIds.contains(concejoId);
    }

    public boolean permiteMesa(Mesa mesa) {
        return permiteConcejo(mesa.getConcejo());
    }

    public boolean permiteZona(Long zonaId) {
        return todas || zonaIds.contains(zonaId);
    }

    /** 403 "Fuera de tu zona" si la mesa no es del ámbito. */
    public void exigirMesa(Mesa mesa) {
        if (!permiteMesa(mesa)) throw fuera();
    }

    public void exigirConcejo(String nombreConcejo) {
        if (!permiteConcejo(nombreConcejo)) throw fuera();
    }

    public void exigirCentral() {
        if (!todas) {
            throw new ErrorDeDatos(HttpStatus.FORBIDDEN, "Solo coordinación central puede hacer esto.");
        }
    }

    public static ErrorDeDatos fuera() {
        return new ErrorDeDatos(HttpStatus.FORBIDDEN, FUERA_DE_ZONA);
    }

    /** Identifica el ámbito para cachés: "*" para todo, o los ids de sus concejos ordenados. */
    public String clave() {
        return todas ? "*" : String.join(",", new TreeSet<>(concejoIds.stream().map(String::valueOf).toList()));
    }
}
