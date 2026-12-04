package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.text.Collator;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Panel de coordinación: totales por Asturias, circunscripción, concejo y mesa, con el reparto D'Hondt en caliente.
 * El resultado es un árbol de mapas (el JSON del contrato de {@code docs/dashboard.md}). Se calcula en segundo plano
 * (como mucho cada {@code interventores.panel.intervalo-ms}, y solo si hay envíos nuevos) y las peticiones reciben el
 * último calculado, con su versión (= id del último envío guardado).
 */
@Service
public class ServicioPanel {
    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final CircunscripcionRepository circunscripciones;
    private final ConcejoRepository concejosRepo;
    private final ActaFotoRepository actas;

    /** Barrera de los concejos: 5 % de los votos válidos (LOREG art. 180). */
    public static final double BARRERA_CONCEJALES = 5.0;

    private static final Logger log = LoggerFactory.getLogger(ServicioPanel.class);

    /** Panel calculado: su versión (= id del último envío guardado al empezar) y el instante en que terminó. */
    private record Calculado(long version, Map<String, Object> panel, long instante) {}

    private final AtomicReference<Calculado> cache = new AtomicReference<>();
    private final long intervaloMs;
    private final LongSupplier reloj;
    private ScheduledExecutorService planificador;

    @Autowired
    public ServicioPanel(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                         CircunscripcionRepository circunscripciones, ConcejoRepository concejosRepo,
                         ActaFotoRepository actas,
                         @Value("${interventores.panel.intervalo-ms:2000}") long intervaloMs) {
        this(envios, mesas, candidaturas, circunscripciones, concejosRepo, actas, intervaloMs, System::currentTimeMillis);
    }

    ServicioPanel(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                  CircunscripcionRepository circunscripciones, ConcejoRepository concejosRepo,
                  ActaFotoRepository actas, long intervaloMs, LongSupplier reloj) {
        this.envios = envios;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.circunscripciones = circunscripciones;
        this.concejosRepo = concejosRepo;
        this.actas = actas;
        this.intervaloMs = intervaloMs;
        this.reloj = reloj;
    }

    /** Arranca el cálculo en segundo plano (hilo propio, para no bloquear los avisos ni los reintentos de Kafka). */
    @PostConstruct
    void iniciar() {
        if (intervaloMs <= 0) return;
        long tick = Math.min(500, intervaloMs);
        planificador = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "panel-calculo");
            t.setDaemon(true);
            return t;
        });
        planificador.scheduleWithFixedDelay(this::refrescar, tick, tick, TimeUnit.MILLISECONDS);
    }

    @PreDestroy
    void parar() {
        if (planificador != null) planificador.shutdownNow();
    }

    /**
     * Versión actual: id del último envío guardado + id de la última foto de acta (0 si no hay). Ambos solo crecen,
     * así que la suma cambia con cada envío y con cada foto nuevas.
     */
    public long version() {
        return envios.maxId() + actas.maxId();
    }

    /**
     * Último panel calculado, sin esperar a que se actualice. Solo la primera vez (si no hay ninguno) se calcula
     * en la propia petición. Con {@code interventores.panel.intervalo-ms=0} se calcula al pedirlo si hay envíos nuevos.
     */
    public Map<String, Object> panel() {
        return actual().panel();
    }

    /** Versión del último panel calculado: es la que se anuncia a los clientes (nunca una más nueva). */
    public long versionCalculada() {
        return actual().version();
    }

    private Calculado actual() {
        Calculado c = cache.get();
        if (intervaloMs <= 0) {
            long v = version();
            return c != null && c.version() == v ? c : calcularYGuardar(v);
        }
        return c != null ? c : calcularYGuardar(version());
    }

    /** Tarea de fondo: recalcula si ha pasado el intervalo desde el último cálculo y hay envíos nuevos. */
    void refrescar() {
        try {
            Calculado c = cache.get();
            if (c == null || reloj.getAsLong() - c.instante() < intervaloMs) return;
            long v = version();
            if (v != c.version()) calcularYGuardar(v);
        } catch (RuntimeException e) {
            log.warn("No se pudo recalcular el panel: {}", e.toString());
        }
    }

    private synchronized Calculado calcularYGuardar(long version) {
        Calculado c = cache.get();
        if (c != null && c.version() == version) return c;
        Map<String, Object> panel = calcular(version);
        Calculado nuevo = new Calculado(version, panel, reloj.getAsLong());
        cache.set(nuevo);
        return nuevo;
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

        void sumar(Mesa m, EnvioVigente[] p, EnvioVigente esc, EnvioVigente escMunicipal) {
            mesas++;
            if (escMunicipal != null) {
                mesasEscrutadasMunicipal++;
                censoEscrutadoMunicipal += m.getCenso();
            }
            censo += m.getCenso();
            for (int i = 0; i < p.length; i++) {
                if (p[i] != null) { mesasP[i]++; censoP[i] += m.getCenso(); votantesP[i] += p[i].votantes(); }
            }
            if (esc != null) {
                mesasEscrutadas++;
                censoEscrutado += m.getCenso();
                votantes += esc.votantes();
                blancos += nz(esc.votosBlancos());
                nulos += nz(esc.votosNulos());
                esc.votos().forEach((s, v) -> votos.merge(s, (long) v, Long::sum));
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

    private static Integer votantes(EnvioVigente e) {
        return e == null ? null : e.votantes();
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

        Map<Long, Map<TipoEnvio, EnvioVigente>> porMesa = new HashMap<>();
        for (EnvioVigente e : envios.vigentesCompletos()) {
            porMesa.computeIfAbsent(e.mesaId(), k -> new EnumMap<>(TipoEnvio.class)).put(e.tipo(), e);
        }
        // Fotos de actas por mesa y tipo: una consulta de conjunto (group by mesa, tipo).
        Map<Long, Map<TipoEnvio, Long>> fotosPorMesa = new HashMap<>();
        for (Object[] f : actas.contarPorMesaYTipo()) {
            fotosPorMesa.computeIfAbsent((Long) f[0], k -> new EnumMap<>(TipoEnvio.class)).put((TipoEnvio) f[1], (Long) f[2]);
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
                    Map<TipoEnvio, EnvioVigente> d = porMesa.getOrDefault(m.getId(), Map.of());
                    EnvioVigente[] p = new EnvioVigente[TipoEnvio.PARTICIPACIONES.size()];
                    for (int i = 0; i < p.length; i++) p[i] = d.get(TipoEnvio.PARTICIPACIONES.get(i));
                    EnvioVigente esc = d.get(TipoEnvio.ESCRUTINIO);
                    EnvioVigente escM = d.get(TipoEnvio.ESCRUTINIO_MUNICIPAL);
                    totalConcejo.sumar(m, p, esc, escM);
                    if (escM != null) {
                        municipal.votantes += escM.votantes();
                        municipal.blancos += nz(escM.votosBlancos());
                        municipal.nulos += nz(escM.votosNulos());
                        escM.votos().forEach((s, v) -> municipal.votos.merge(s, (long) v, Long::sum));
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
                    // Tipos cuyo dato vigente lo puso coordinación (el interventor ya no puede cambiarlos).
                    List<String> fijados = new ArrayList<>();
                    for (TipoEnvio t : TipoEnvio.values()) {
                        EnvioVigente v = d.get(t);
                        if (v != null && v.porCoordinacion()) fijados.add(t.name());
                    }
                    mm.put("fijadosPorCoordinacion", fijados);
                    Map<TipoEnvio, Long> fotos = fotosPorMesa.getOrDefault(m.getId(), Map.of());
                    Map<String, Object> contadorActas = new LinkedHashMap<>();
                    contadorActas.put(TipoEnvio.ESCRUTINIO.name(), fotos.getOrDefault(TipoEnvio.ESCRUTINIO, 0L));
                    contadorActas.put(TipoEnvio.ESCRUTINIO_MUNICIPAL.name(), fotos.getOrDefault(TipoEnvio.ESCRUTINIO_MUNICIPAL, 0L));
                    mm.put("actas", contadorActas);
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

    private static Map<String, Object> escrutinio(EnvioVigente e, List<String> siglas) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("votantes", e.votantes());
        r.put("blancos", nz(e.votosBlancos()));
        r.put("nulos", nz(e.votosNulos()));
        Map<String, Integer> votos = new LinkedHashMap<>();
        siglas.forEach(s -> votos.put(s, e.votos().getOrDefault(s, 0)));
        r.put("votos", votos);
        r.put("version", e.version());
        r.put("recibidoEn", e.recibidoEn());
        r.put("porCoordinacion", e.porCoordinacion());
        return r;
    }
}
