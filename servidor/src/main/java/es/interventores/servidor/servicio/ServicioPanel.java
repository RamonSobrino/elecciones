package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.text.Collator;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Panel de coordinación: totales por Asturias, circunscripción, concejo y mesa, con el reparto D'Hondt en caliente.
 * El resultado es un árbol de mapas (el JSON del contrato de {@code docs/dashboard.md}). Se guarda en memoria
 * el último panel calculado, por versión (= id del último envío guardado).
 */
@Service
public class ServicioPanel {
    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final CircunscripcionRepository circunscripciones;
    private final ConcejoRepository concejosRepo;

    /** Barrera de los concejos: 5 % de los votos válidos (LOREG art. 180). */
    public static final double BARRERA_CONCEJALES = 5.0;

    private record Calculado(long version, Map<String, Object> panel) {}

    private final AtomicReference<Calculado> cache = new AtomicReference<>();

    public ServicioPanel(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                         CircunscripcionRepository circunscripciones, ConcejoRepository concejosRepo) {
        this.envios = envios;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.circunscripciones = circunscripciones;
        this.concejosRepo = concejosRepo;
    }

    /** Versión actual: el id del último envío guardado (0 si no hay ninguno). */
    public long version() {
        return envios.maxId();
    }

    /** Panel de la versión actual; si no ha cambiado desde el último cálculo, devuelve el guardado. */
    public Map<String, Object> panel() {
        long version = version();
        Calculado c = cache.get();
        if (c != null && c.version() == version) return c.panel();
        synchronized (this) {
            c = cache.get();
            if (c != null && c.version() == version) return c.panel();
            Map<String, Object> nuevo = calcular(version);
            cache.set(new Calculado(version, nuevo));
            return nuevo;
        }
    }

    /** Totales de un ámbito (el "Bloque" del contrato). */
    private static final class Acumulador {
        int mesas, mesasEscrutadas, mesasEscrutadasMunicipal;
        long censo, censoEscrutado, censoEscrutadoMunicipal, votantes, blancos, nulos;
        /** Por lectura de participación (12, 14, 16, 18): mesas que la han enviado, su censo y sus votantes. */
        final int[] mesasP = new int[4];
        final long[] censoP = new long[4];
        final long[] votantesP = new long[4];
        final Map<String, Long> votos = new LinkedHashMap<>();

        void sumar(Mesa m, Envio[] p, Envio esc, Envio escMunicipal) {
            mesas++;
            if (escMunicipal != null) {
                mesasEscrutadasMunicipal++;
                censoEscrutadoMunicipal += m.getCenso();
            }
            censo += m.getCenso();
            for (int i = 0; i < p.length; i++) {
                if (p[i] != null) { mesasP[i]++; censoP[i] += m.getCenso(); votantesP[i] += p[i].getVotantes(); }
            }
            if (esc != null) {
                mesasEscrutadas++;
                censoEscrutado += m.getCenso();
                votantes += esc.getVotantes();
                blancos += nz(esc.getVotosBlancos());
                nulos += nz(esc.getVotosNulos());
                esc.getVotosCandidaturas().forEach((s, v) -> votos.merge(s, (long) v, Long::sum));
            }
        }

        void sumar(Acumulador o) {
            mesas += o.mesas; mesasEscrutadas += o.mesasEscrutadas;
            mesasEscrutadasMunicipal += o.mesasEscrutadasMunicipal; censoEscrutadoMunicipal += o.censoEscrutadoMunicipal;
            for (int i = 0; i < mesasP.length; i++) {
                mesasP[i] += o.mesasP[i]; censoP[i] += o.censoP[i]; votantesP[i] += o.votantesP[i];
            }
            censo += o.censo; censoEscrutado += o.censoEscrutado; votantes += o.votantes;
            blancos += o.blancos; nulos += o.nulos;
            o.votos.forEach((s, v) -> votos.merge(s, v, Long::sum));
        }

        Map<String, Object> aMapa(Map<String, Object> destino) {
            destino.put("mesas", mesas);
            destino.put("censo", censo);
            for (int i = 0; i < mesasP.length; i++) {
                int hora = TipoEnvio.PARTICIPACIONES.get(i).hora();
                destino.put("mesas" + hora, mesasP[i]);
                destino.put("censo" + hora, censoP[i]);
                destino.put("votantes" + hora, votantesP[i]);
            }
            destino.put("mesasEscrutadas", mesasEscrutadas);
            destino.put("censoEscrutado", censoEscrutado);
            destino.put("votantes", votantes);
            destino.put("blancos", blancos);
            destino.put("nulos", nulos);
            destino.put("votos", votos);
            destino.put("mesasEscrutadasMunicipal", mesasEscrutadasMunicipal);
            destino.put("censoEscrutadoMunicipal", censoEscrutadoMunicipal);
            return destino;
        }
    }

    private static int nz(Integer n) {
        return n == null ? 0 : n;
    }

    private static Integer votantes(Envio e) {
        return e == null ? null : e.getVotantes();
    }

    private static Acumulador nuevo(List<String> siglas) {
        Acumulador a = new Acumulador();
        siglas.forEach(s -> a.votos.put(s, 0L));
        return a;
    }

    @Transactional(readOnly = true)
    Map<String, Object> calcular(long version) {
        List<Candidatura> cands = candidaturas.autonomicas();
        List<String> siglas = cands.stream().map(Candidatura::getSiglas).toList();

        Map<String, List<Candidatura>> municipalesDeConcejo = new HashMap<>();
        for (Candidatura c : candidaturas.todasMunicipales()) {
            municipalesDeConcejo.computeIfAbsent(c.getConcejo().getNombre(), k -> new ArrayList<>()).add(c);
        }

        Map<Long, Map<TipoEnvio, Envio>> porMesa = new HashMap<>();
        for (Envio e : envios.vigentes()) {
            porMesa.computeIfAbsent(e.getMesa().getId(), k -> new EnumMap<>(TipoEnvio.class)).put(e.getTipo(), e);
        }
        Map<Long, List<Mesa>> mesasDeCirc = new HashMap<>();
        for (Mesa m : mesas.todasConCircunscripcion()) {
            mesasDeCirc.computeIfAbsent(m.getCircunscripcion().getId(), k -> new ArrayList<>()).add(m);
        }

        Map<String, Concejo> legales = new HashMap<>();
        concejosRepo.findAll().forEach(c -> legales.put(c.getNombre(), c));

        Collator collator = Collator.getInstance(Locale.forLanguageTag("es"));
        Acumulador asturias = nuevo(siglas);
        Map<String, Integer> escanosAsturias = new TreeMap<>();
        siglas.forEach(s -> escanosAsturias.put(s, 0));
        List<Map<String, Object>> listaCircs = new ArrayList<>();

        List<Circunscripcion> circs = new ArrayList<>(circunscripciones.findAll());
        circs.sort(Comparator.comparing(Circunscripcion::getId));
        for (Circunscripcion c : circs) {
            Acumulador totalCirc = nuevo(siglas);
            Map<String, List<Mesa>> porConcejo = new TreeMap<>(collator);
            for (Mesa m : mesasDeCirc.getOrDefault(c.getId(), List.of())) {
                porConcejo.computeIfAbsent(m.getConcejo(), k -> new ArrayList<>()).add(m);
            }
            List<Map<String, Object>> listaConcejos = new ArrayList<>();
            for (var entrada : porConcejo.entrySet()) {
                Acumulador totalConcejo = nuevo(siglas);
                List<Candidatura> municipales = municipalesDeConcejo.getOrDefault(entrada.getKey(), List.of());
                List<String> siglasMunicipales = municipales.stream().map(Candidatura::getSiglas).toList();
                Acumulador municipal = nuevo(siglasMunicipales);
                List<Map<String, Object>> listaMesas = new ArrayList<>();
                entrada.getValue().sort(Comparator.comparing(Mesa::getCodigo));
                for (Mesa m : entrada.getValue()) {
                    Map<TipoEnvio, Envio> d = porMesa.getOrDefault(m.getId(), Map.of());
                    Envio[] p = new Envio[TipoEnvio.PARTICIPACIONES.size()];
                    for (int i = 0; i < p.length; i++) p[i] = d.get(TipoEnvio.PARTICIPACIONES.get(i));
                    Envio esc = d.get(TipoEnvio.ESCRUTINIO);
                    Envio escM = d.get(TipoEnvio.ESCRUTINIO_MUNICIPAL);
                    totalConcejo.sumar(m, p, esc, escM);
                    if (escM != null) {
                        municipal.votantes += escM.getVotantes();
                        municipal.blancos += nz(escM.getVotosBlancos());
                        municipal.nulos += nz(escM.getVotosNulos());
                        escM.getVotosCandidaturas().forEach((s, v) -> municipal.votos.merge(s, (long) v, Long::sum));
                    }
                    Map<String, Object> mm = new LinkedHashMap<>();
                    mm.put("codigo", m.getCodigo());
                    mm.put("colegio", m.getColegio());
                    mm.put("localidad", m.getLocalidad());
                    mm.put("direccion", m.getDireccion());
                    mm.put("censo", m.getCenso());
                    for (int i = 0; i < p.length; i++) {
                        mm.put("p" + TipoEnvio.PARTICIPACIONES.get(i).hora(), votantes(p[i]));
                    }
                    mm.put("escrutinio", esc == null ? null : escrutinio(esc, siglas));
                    mm.put("escrutinioMunicipal", escM == null ? null : escrutinio(escM, siglasMunicipales));
                    listaMesas.add(mm);
                }
                totalCirc.sumar(totalConcejo);
                Map<String, Object> cj = new LinkedHashMap<>();
                cj.put("nombre", entrada.getKey());
                Concejo legal = legales.get(entrada.getKey());
                cj.put("ine", legal == null ? null : legal.getIne());
                cj.put("concejales", legal == null ? null : legal.getConcejales());
                totalConcejo.aMapa(cj);
                cj.put("candidaturasMunicipales", candidaturasSalida(municipales));
                Map<String, Object> mun = new LinkedHashMap<>();
                mun.put("mesasEscrutadas", totalConcejo.mesasEscrutadasMunicipal);
                mun.put("censoEscrutado", totalConcejo.censoEscrutadoMunicipal);
                mun.put("votantes", municipal.votantes);
                mun.put("blancos", municipal.blancos);
                mun.put("nulos", municipal.nulos);
                mun.put("votos", municipal.votos);
                cj.put("municipal", mun);
                cj.put("repartoConcejales", legal == null ? null : repartoConcejales(municipal.votos, municipal.blancos, legal.getConcejales()));
                // En el concejo la clave "mesas" (que en el Bloque es un número) lleva la lista de mesas del contrato.
                cj.put("mesas", listaMesas);
                listaConcejos.add(cj);
            }
            asturias.sumar(totalCirc);

            Map<String, Integer> votosInt = new LinkedHashMap<>();
            totalCirc.votos.forEach((s, v) -> votosInt.put(s, Math.toIntExact(v)));
            Dhondt.Detalle d = Dhondt.detalle(votosInt, Math.toIntExact(totalCirc.blancos), c.getEscanos(),
                    ServicioResultados.BARRERA);
            d.escanos().forEach((s, n) -> escanosAsturias.merge(s, n, Integer::sum));

            Map<String, Object> circ = new LinkedHashMap<>();
            circ.put("nombre", c.getNombre());
            circ.put("escanosEnJuego", c.getEscanos());
            circ.put("barrera", ServicioResultados.BARRERA);
            totalCirc.aMapa(circ);
            circ.put("reparto", reparto(d));
            circ.put("concejos", listaConcejos);
            listaCircs.add(circ);
        }

        Map<String, Object> panel = new LinkedHashMap<>();
        panel.put("version", version);
        panel.put("generadoEn", Instant.now().toString());
        List<Map<String, Object>> listaCands = candidaturasSalida(cands);
        panel.put("barreraConcejales", BARRERA_CONCEJALES);
        panel.put("candidaturas", listaCands);
        Map<String, Object> ast = new LinkedHashMap<>();
        asturias.aMapa(ast);
        ast.put("escanos", escanosAsturias);
        panel.put("asturias", ast);
        panel.put("circunscripciones", listaCircs);
        return panel;
    }

    private static List<Map<String, Object>> candidaturasSalida(List<Candidatura> cands) {
        List<Map<String, Object>> lista = new ArrayList<>();
        for (Candidatura c : cands) {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("siglas", c.getSiglas());
            m.put("nombre", c.getNombre());
            m.put("orden", c.getOrden());
            lista.add(m);
        }
        return lista;
    }

    /**
     * Reparto de concejales con los votos del escrutinio municipal del concejo: D'Hondt con barrera del 5 % de los
     * votos válidos del municipio (LOREG art. 180).
     */
    static Map<String, Object> repartoConcejales(Map<String, Long> votos, long blancos, int concejales) {
        Map<String, Integer> votosInt = new LinkedHashMap<>();
        votos.forEach((s, v) -> votosInt.put(s, Math.toIntExact(v)));
        return reparto(Dhondt.detalle(votosInt, Math.toIntExact(blancos), concejales, BARRERA_CONCEJALES));
    }

    private static Map<String, Object> reparto(Dhondt.Detalle d) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("escanos", d.escanos());
        r.put("validos", d.validos());
        r.put("votosBarrera", d.votosBarrera());
        r.put("superanBarrera", d.superanBarrera());
        r.put("ultimoEscano", d.ultimoEscano() == null ? null
                : Map.of("siglas", d.ultimoEscano().siglas(), "cociente", d.ultimoEscano().cociente()));
        r.put("siguiente", d.siguiente() == null ? null
                : Map.of("siglas", d.siguiente().siglas(), "cociente", d.siguiente().cociente(),
                        "votosQueFaltan", d.siguiente().votosQueFaltan()));
        return r;
    }

    private static Map<String, Object> escrutinio(Envio e, List<String> siglas) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("votantes", e.getVotantes());
        r.put("blancos", nz(e.getVotosBlancos()));
        r.put("nulos", nz(e.getVotosNulos()));
        Map<String, Integer> votos = new LinkedHashMap<>();
        siglas.forEach(s -> votos.put(s, e.getVotosCandidaturas().getOrDefault(s, 0)));
        r.put("votos", votos);
        r.put("version", e.getVersion());
        r.put("recibidoEn", e.getRecibidoEn());
        return r;
    }
}
