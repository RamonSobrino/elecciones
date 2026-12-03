package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ServicioResultados {
    /** Barrera electoral de Asturias: 3 % de los votos válidos de la circunscripción. */
    public static final double BARRERA = 3.0;

    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final CircunscripcionRepository circunscripciones;

    public ServicioResultados(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                              CircunscripcionRepository circunscripciones) {
        this.envios = envios;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.circunscripciones = circunscripciones;
    }

    public record Totales(int mesas, int mesasEscrutadas, long censoEscrutado, long votantes, long blancos,
                          long nulos, Map<String, Long> votos, Map<String, Integer> escanos) {}

    public record ResultadoMesa(String mesa, String concejo, String circunscripcion, int censo,
                                Integer participacion12, Integer participacion14,
                                Integer participacion16, Integer participacion18, Integer votantesEscrutinio,
                                Integer versionEscrutinio, Integer votantesEscrutinioMunicipal) {}

    public record Resumen(Totales asturias, Map<String, Totales> porCircunscripcion, List<ResultadoMesa> mesas) {}

    private static final class Acumulador {
        int mesas, escrutadas;
        long censo, votantes, blancos, nulos;
        final Map<String, Long> votos = new LinkedHashMap<>();

        Totales cerrar(Map<String, Integer> escanos) {
            return new Totales(mesas, escrutadas, censo, votantes, blancos, nulos, votos, escanos);
        }
    }

    @Transactional(readOnly = true)
    public Resumen calcular() {
        Map<Long, Map<TipoEnvio, EnvioVigente>> porMesa = new HashMap<>();
        for (EnvioVigente e : envios.vigentesCompletos()) {
            porMesa.computeIfAbsent(e.mesaId(), k -> new EnumMap<>(TipoEnvio.class)).put(e.tipo(), e);
        }
        List<String> siglas = candidaturas.autonomicas().stream()
                .map(Candidatura::getSiglas).toList();

        Acumulador total = nuevo(siglas);
        Map<String, Acumulador> porCirc = new LinkedHashMap<>();
        List<ResultadoMesa> filas = new ArrayList<>();

        for (Mesa m : mesas.todasConCircunscripcion().stream().sorted(Comparator.comparing(Mesa::getCodigo)).toList()) {
            String circ = m.getCircunscripcion().getNombre();
            Acumulador ac = porCirc.computeIfAbsent(circ, k -> nuevo(siglas));
            ac.mesas++;
            total.mesas++;
            Map<TipoEnvio, EnvioVigente> datos = porMesa.getOrDefault(m.getId(), Map.of());
            EnvioVigente esc = datos.get(TipoEnvio.ESCRUTINIO);
            if (esc != null) {
                for (Acumulador a : List.of(ac, total)) {
                    a.escrutadas++;
                    a.censo += m.getCenso();
                    a.votantes += esc.votantes();
                    a.blancos += nz(esc.votosBlancos());
                    a.nulos += nz(esc.votosNulos());
                    esc.votos().forEach((s, v) -> a.votos.merge(s, (long) v, Long::sum));
                }
            }
            filas.add(new ResultadoMesa(m.getCodigo(), m.getConcejo(), circ, m.getCenso(),
                    votantes(datos.get(TipoEnvio.PARTICIPACION_12)), votantes(datos.get(TipoEnvio.PARTICIPACION_14)),
                    votantes(datos.get(TipoEnvio.PARTICIPACION_16)), votantes(datos.get(TipoEnvio.PARTICIPACION_18)),
                    votantes(esc), esc == null ? null : esc.version(),
                    votantes(datos.get(TipoEnvio.ESCRUTINIO_MUNICIPAL))));
        }

        Map<String, Totales> circs = new LinkedHashMap<>();
        Map<String, Integer> escanosTotales = new TreeMap<>();
        siglas.forEach(s -> escanosTotales.put(s, 0));
        for (Circunscripcion c : circunscripciones.findAll()) {
            Acumulador ac = porCirc.getOrDefault(c.getNombre(), nuevo(siglas));
            Map<String, Integer> votosInt = new LinkedHashMap<>();
            ac.votos.forEach((s, v) -> votosInt.put(s, Math.toIntExact(v)));
            Map<String, Integer> escanos = Dhondt.repartir(votosInt, Math.toIntExact(ac.blancos), c.getEscanos(), BARRERA);
            escanos.forEach((s, n) -> escanosTotales.merge(s, n, Integer::sum));
            circs.put(c.getNombre(), ac.cerrar(escanos));
        }
        return new Resumen(total.cerrar(escanosTotales), circs, filas);
    }

    private static Acumulador nuevo(List<String> siglas) {
        Acumulador a = new Acumulador();
        siglas.forEach(s -> a.votos.put(s, 0L));
        return a;
    }

    private static Integer votantes(EnvioVigente e) {
        return e == null ? null : e.votantes();
    }

    private static int nz(Integer n) {
        return n == null ? 0 : n;
    }
}
