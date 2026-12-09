package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.text.Collator;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Cálculo del panel de coordinación. {@link #calcular} lee la base de datos con consultas de conjunto (sin N+1) y
 * construye un {@link Modelo} de toda Asturias; {@link #vista} produce el JSON de un ámbito (coordinación central o
 * un coordinador de zona) a partir del modelo, sin volver a consultar y con caché por ámbito dentro de cada modelo.
 */
@Service
public class CalculadorPanel {
    /** Barrera de los concejos: 5 % de los votos válidos (LOREG art. 180). */
    public static final double BARRERA_CONCEJALES = 5.0;

    /** Horas de la comparativa: las cuatro lecturas de participación y el resultado final. */
    static final List<String> HORAS = List.of("12", "14", "16", "18", "FINAL");

    private final EnvioRepository envios;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final CircunscripcionRepository circunscripciones;
    private final ConcejoRepository concejosRepo;
    private final ActaFotoRepository actas;
    private final ConstitucionMesaRepository constituciones;
    private final IncidenciaRepository incidencias;
    private final IncidenciaHistorialRepository historial;
    private final InterventorRepository interventores;
    private final ParticipacionReferenciaRepository referencias;
    private final ZonaRepository zonas;
    private final JornadaConfig jornada;
    private final String etiquetaReferencia;

    public CalculadorPanel(EnvioRepository envios, MesaRepository mesas, CandidaturaRepository candidaturas,
                           CircunscripcionRepository circunscripciones, ConcejoRepository concejosRepo,
                           ActaFotoRepository actas, ConstitucionMesaRepository constituciones,
                           IncidenciaRepository incidencias, IncidenciaHistorialRepository historial,
                           InterventorRepository interventores, ParticipacionReferenciaRepository referencias,
                           ZonaRepository zonas, JornadaConfig jornada,
                           @Value("${interventores.referencia.eleccion:Autonómicas 2023}") String etiquetaReferencia) {
        this.envios = envios;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.circunscripciones = circunscripciones;
        this.concejosRepo = concejosRepo;
        this.actas = actas;
        this.constituciones = constituciones;
        this.incidencias = incidencias;
        this.historial = historial;
        this.interventores = interventores;
        this.referencias = referencias;
        this.zonas = zonas;
        this.jornada = jornada;
        this.etiquetaReferencia = etiquetaReferencia;
    }

    /**
     * Qué hace falta recalcular: {@code version} es la que ve el cliente (suma de los últimos ids de envío, documento,
     * constitución y cambio de incidencia); {@code accesos} (último login) y {@code generacion} (cambios de zonas y
     * usuarios hechos en esta instancia) solo fuerzan el recálculo, sin cambiar la versión anunciada.
     */
    public record Clave(long version, long accesos, long generacion) {}

    /** Versión del panel: cualquier envío, foto, constitución o cambio de incidencia la hace crecer. */
    public long version() {
        return envios.maxId() + actas.maxId() + constituciones.maxId() + historial.maxId();
    }

    public Clave clave(long generacion) {
        OffsetDateTime acceso = interventores.maxUltimoAcceso();
        java.time.Instant i = acceso == null ? null : acceso.toInstant();
        // Microsegundos: dos logins en el mismo milisegundo también deben notarse.
        return new Clave(version(), i == null ? 0 : i.getEpochSecond() * 1_000_000L + i.getNano() / 1_000, generacion);
    }

    // ---------------------------------------------------------------- acumuladores

    /** Totales de un ámbito (el "Bloque" del contrato). */
    static final class Acumulador {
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

    /** Datos de jornada de un ámbito: constitución, cobertura, incidencias y participación de referencia. */
    static final class Jornada {
        int constituidas, noConstituidas, sinDato;
        int verde, ambar, rojo;
        final int[] porEstado = new int[EstadoIncidencia.values().length];
        final int[] porGravedad = new int[GravedadIncidencia.values().length];
        final int[] abiertasPorGravedad = new int[GravedadIncidencia.values().length];
        /** Referencia por hora (12, 14, 16, 18, FINAL): votantes y censo de los concejos que ya han informado. */
        final long[] refVotantes = new long[HORAS.size()];
        final long[] refCenso = new long[HORAS.size()];

        void sumar(Jornada o) {
            constituidas += o.constituidas; noConstituidas += o.noConstituidas; sinDato += o.sinDato;
            verde += o.verde; ambar += o.ambar; rojo += o.rojo;
            for (int i = 0; i < porEstado.length; i++) porEstado[i] += o.porEstado[i];
            for (int i = 0; i < porGravedad.length; i++) {
                porGravedad[i] += o.porGravedad[i];
                abiertasPorGravedad[i] += o.abiertasPorGravedad[i];
            }
            for (int i = 0; i < refVotantes.length; i++) { refVotantes[i] += o.refVotantes[i]; refCenso[i] += o.refCenso[i]; }
        }

        int abiertas() {
            return porEstado[EstadoIncidencia.ABIERTA.ordinal()] + porEstado[EstadoIncidencia.EN_GESTION.ordinal()];
        }

        void aMapa(Map<String, Object> destino, Acumulador a, String eleccion) {
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("constituidas", constituidas);
            c.put("noConstituidas", noConstituidas);
            c.put("sinDato", sinDato);
            destino.put("constitucion", c);

            Map<String, Object> cob = new LinkedHashMap<>();
            cob.put("verde", verde);
            cob.put("ambar", ambar);
            cob.put("rojo", rojo);
            destino.put("cobertura", cob);

            Map<String, Object> inc = new LinkedHashMap<>();
            int total = 0;
            for (int n : porEstado) total += n;
            inc.put("total", total);
            inc.put("abiertas", abiertas());
            inc.put("abiertasAltas", abiertasPorGravedad[GravedadIncidencia.ALTA.ordinal()]);
            Map<String, Object> pe = new LinkedHashMap<>();
            for (EstadoIncidencia e : EstadoIncidencia.values()) pe.put(e.name(), porEstado[e.ordinal()]);
            inc.put("porEstado", pe);
            Map<String, Object> pg = new LinkedHashMap<>();
            Map<String, Object> pag = new LinkedHashMap<>();
            for (GravedadIncidencia g : GravedadIncidencia.values()) {
                pg.put(g.name(), porGravedad[g.ordinal()]);
                pag.put(g.name(), abiertasPorGravedad[g.ordinal()]);
            }
            inc.put("porGravedad", pg);
            inc.put("abiertasPorGravedad", pag);
            destino.put("incidencias", inc);

            Map<String, Object> comp = new LinkedHashMap<>();
            comp.put("eleccion", eleccion);
            List<Map<String, Object>> horas = new ArrayList<>();
            for (int i = 0; i < HORAS.size(); i++) {
                long votantes, censo;
                int mesasInformadas;
                if (i < 4) {
                    mesasInformadas = a.mesasP[i]; censo = a.censoP[i]; votantes = a.votantesP[i];
                } else {
                    mesasInformadas = a.mesasEscrutadas; censo = a.censoEscrutado; votantes = a.votantes;
                }
                Double actual = mesasInformadas > 0 && censo > 0 ? redondear(100.0 * votantes / censo) : null;
                Double ref = refCenso[i] > 0 ? redondear(100.0 * refVotantes[i] / refCenso[i]) : null;
                Map<String, Object> h = new LinkedHashMap<>();
                h.put("hora", HORAS.get(i));
                h.put("actual", actual);
                h.put("referencia", actual == null ? null : ref);
                h.put("diferencia", actual == null || ref == null ? null : redondear(actual - ref));
                h.put("mesasInformadas", mesasInformadas);
                horas.add(h);
            }
            comp.put("horas", horas);
            destino.put("comparativa", comp);
        }
    }

    static double redondear(double v) {
        return Math.round(v * 100.0) / 100.0;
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

    // ---------------------------------------------------------------- modelo

    /** Un concejo ya calculado: su JSON completo (con sus mesas) y sus acumuladores para sumar en otros ámbitos. */
    static final class NodoConcejo {
        String nombre;
        Long concejoId;
        Long zonaId;
        Acumulador total;
        Jornada jornada;
        Map<String, Object> json;
    }

    static final class NodoCirc {
        Circunscripcion circunscripcion;
        List<NodoConcejo> concejos = new ArrayList<>();
    }

    static final class NodoZona {
        Zona zona;
        List<NodoConcejo> concejos = new ArrayList<>();
        List<Concejo> legales = new ArrayList<>();
    }

    /** Todo lo calculado para una {@link Clave}; las vistas por ámbito se guardan aquí y mueren con el modelo. */
    public static class Modelo {
        Clave clave;
        List<String> siglas;
        List<Map<String, Object>> candidaturas;
        List<NodoCirc> circs = new ArrayList<>();
        List<NodoZona> zonas = new ArrayList<>();
        final Map<String, Map<String, Object>> vistas = new ConcurrentHashMap<>();
        /** Referencia de toda Asturias por hora (sin concejo): solo para el bloque {@code asturias} central. */
        Map<String, ParticipacionReferencia> refAsturias = Map.of();

        public Clave clave() { return clave; }
    }

    @Transactional(readOnly = true)
    public Modelo calcular(Clave clave) {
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
        // Documentos por mesa y tipo: una consulta de conjunto (group by mesa, tipo).
        Map<Long, Map<TipoDocumento, Long>> fotosPorMesa = new HashMap<>();
        for (Object[] f : actas.contarPorMesaYTipo()) {
            fotosPorMesa.computeIfAbsent((Long) f[0], k -> new EnumMap<>(TipoDocumento.class)).put((TipoDocumento) f[1], (Long) f[2]);
        }
        // Constitución vigente por mesa (una consulta).
        Map<Long, Boolean> constituida = new HashMap<>();
        for (ConstitucionMesa c : constituciones.vigentes()) constituida.put(c.getMesa().getId(), c.isConstituida());
        // Cobertura: interventores activos por mesa (cuántos y cuántos han entrado) y concejos con apoderado.
        Map<Long, int[]> interventoresPorMesa = new HashMap<>();
        for (Object[] f : interventores.accesosActivosPorMesa()) {
            int[] n = interventoresPorMesa.computeIfAbsent((Long) f[0], k -> new int[2]);
            n[0]++;
            if (jornada.haEntrado((OffsetDateTime) f[1])) n[1]++;
        }
        Set<String> concejosConApoderado = new HashSet<>(interventores.concejosConApoderado());
        // Incidencias por mesa: estado y gravedad (una consulta de conjunto).
        Map<Long, List<Object[]>> incidenciasPorMesa = new HashMap<>();
        for (Object[] f : incidencias.contarPorMesa()) {
            incidenciasPorMesa.computeIfAbsent((Long) f[0], k -> new ArrayList<>()).add(f);
        }
        // Participación de referencia por concejo y hora.
        Map<Long, Map<String, ParticipacionReferencia>> refPorConcejo = new HashMap<>();
        Map<String, ParticipacionReferencia> refAsturias = new HashMap<>();
        for (ParticipacionReferencia r : referencias.todas()) {
            if (r.getConcejo() == null) { refAsturias.put(r.getHora(), r); continue; }
            refPorConcejo.computeIfAbsent(r.getConcejo().getId(), k -> new HashMap<>()).put(r.getHora(), r);
        }
        Map<Long, List<Mesa>> mesasDeCirc = new HashMap<>();
        for (Mesa m : mesas.todasConCircunscripcion()) {
            mesasDeCirc.computeIfAbsent(m.getCircunscripcion().getId(), k -> new ArrayList<>()).add(m);
        }

        Map<String, Concejo> legales = new HashMap<>();
        concejosRepo.todosConZona().forEach(c -> legales.put(c.getNombre(), c));

        Collator collator = Collator.getInstance(Locale.forLanguageTag("es"));
        Modelo modelo = new Modelo();
        modelo.clave = clave;
        modelo.refAsturias = refAsturias;
        modelo.siglas = siglas;
        modelo.candidaturas = candidaturasSalida(cands);

        List<Circunscripcion> circs = new ArrayList<>(circunscripciones.findAll());
        circs.sort(Comparator.comparing(Circunscripcion::getId));
        for (Circunscripcion c : circs) {
            NodoCirc nodoCirc = new NodoCirc();
            nodoCirc.circunscripcion = c;
            Map<String, List<Mesa>> porConcejo = new TreeMap<>(collator);
            for (Mesa m : mesasDeCirc.getOrDefault(c.getId(), List.of())) {
                porConcejo.computeIfAbsent(m.getConcejo(), k -> new ArrayList<>()).add(m);
            }
            for (var entrada : porConcejo.entrySet()) {
                NodoConcejo nodo = new NodoConcejo();
                nodo.nombre = entrada.getKey();
                Concejo legal = legales.get(entrada.getKey());
                nodo.concejoId = legal == null ? null : legal.getId();
                nodo.zonaId = legal == null || legal.getZona() == null ? null : legal.getZona().getId();
                Acumulador totalConcejo = nuevo(siglas);
                Jornada jc = new Jornada();
                List<Candidatura> municipales = municipalesDeConcejo.getOrDefault(entrada.getKey(), List.of());
                List<String> siglasMunicipales = municipales.stream().map(Candidatura::getSiglas).toList();
                Acumulador municipal = nuevo(siglasMunicipales);
                List<Map<String, Object>> listaMesas = new ArrayList<>();
                boolean apoderado = concejosConApoderado.contains(entrada.getKey());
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
                    Map<TipoDocumento, Long> fotos = fotosPorMesa.getOrDefault(m.getId(), Map.of());
                    Map<String, Object> contadorActas = new LinkedHashMap<>();
                    for (TipoDocumento t : TipoDocumento.values()) contadorActas.put(t.name(), fotos.getOrDefault(t, 0L));
                    mm.put("actas", contadorActas);

                    // Constitución
                    Boolean cons = constituida.get(m.getId());
                    mm.put("constitucion", cons == null ? "SIN_DATO" : cons ? "CONSTITUIDA" : "NO_CONSTITUIDA");
                    if (cons == null) jc.sinDato++; else if (cons) jc.constituidas++; else jc.noConstituidas++;
                    // Cobertura
                    int[] ints = interventoresPorMesa.getOrDefault(m.getId(), new int[2]);
                    Cobertura.Estado cob = Cobertura.clasificar(Boolean.TRUE.equals(cons), ints[0], ints[1], apoderado);
                    mm.put("cobertura", cob.cobertura().name());
                    mm.put("motivo", cob.motivo());
                    switch (cob.cobertura()) {
                        case VERDE -> jc.verde++;
                        case AMBAR -> jc.ambar++;
                        case ROJO -> jc.rojo++;
                    }
                    // Incidencias
                    int abiertas = 0;
                    for (Object[] f : incidenciasPorMesa.getOrDefault(m.getId(), List.of())) {
                        EstadoIncidencia est = (EstadoIncidencia) f[1];
                        GravedadIncidencia gra = (GravedadIncidencia) f[2];
                        int n = Math.toIntExact((Long) f[3]);
                        jc.porEstado[est.ordinal()] += n;
                        jc.porGravedad[gra.ordinal()] += n;
                        if (est != EstadoIncidencia.RESUELTA) {
                            jc.abiertasPorGravedad[gra.ordinal()] += n;
                            abiertas += n;
                        }
                    }
                    mm.put("incidenciasAbiertas", abiertas);
                    listaMesas.add(mm);
                }
                // Referencia: solo con las horas en que el concejo ya tiene alguna mesa informada.
                Map<String, ParticipacionReferencia> refs = nodo.concejoId == null ? Map.of()
                        : refPorConcejo.getOrDefault(nodo.concejoId, Map.of());
                for (int i = 0; i < HORAS.size(); i++) {
                    int informadas = i < 4 ? totalConcejo.mesasP[i] : totalConcejo.mesasEscrutadas;
                    ParticipacionReferencia r = refs.get(HORAS.get(i));
                    if (informadas > 0 && r != null) { jc.refVotantes[i] += r.getVotantes(); jc.refCenso[i] += r.getCenso(); }
                }

                Map<String, Object> cj = new LinkedHashMap<>();
                cj.put("nombre", entrada.getKey());
                cj.put("ine", legal == null ? null : legal.getIne());
                cj.put("concejales", legal == null ? null : legal.getConcejales());
                totalConcejo.aMapa(cj);
                jc.aMapa(cj, totalConcejo, etiquetaReferencia);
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
                nodo.total = totalConcejo;
                nodo.jornada = jc;
                nodo.json = cj;
                nodoCirc.concejos.add(nodo);
            }
            modelo.circs.add(nodoCirc);
        }

        // Zonas: sus concejos (los que tienen mesas, ya calculados) y los legales para listarlos.
        Map<Long, NodoConcejo> nodosPorId = new HashMap<>();
        modelo.circs.forEach(c -> c.concejos.forEach(n -> { if (n.concejoId != null) nodosPorId.put(n.concejoId, n); }));
        Map<Long, List<Concejo>> concejosDeZona = new HashMap<>();
        legales.values().forEach(c -> {
            if (c.getZona() != null) concejosDeZona.computeIfAbsent(c.getZona().getId(), k -> new ArrayList<>()).add(c);
        });
        for (Zona z : zonas.findAllByOrderByOrdenAscNombreAsc()) {
            NodoZona nz = new NodoZona();
            nz.zona = z;
            List<Concejo> cs = new ArrayList<>(concejosDeZona.getOrDefault(z.getId(), List.of()));
            cs.sort(Comparator.comparing(Concejo::getNombre, collator));
            nz.legales = cs;
            for (Concejo c : cs) {
                NodoConcejo n = nodosPorId.get(c.getId());
                if (n != null) nz.concejos.add(n);
            }
            modelo.zonas.add(nz);
        }
        return modelo;
    }

    // ---------------------------------------------------------------- vistas por ámbito

    /** JSON del panel para un ámbito (caché por ámbito dentro del modelo). */
    public Map<String, Object> vista(Modelo m, AmbitoCoordinacion ambito) {
        return m.vistas.computeIfAbsent(ambito.clave(), k -> construirVista(m, ambito));
    }

    private static boolean visible(NodoConcejo n, AmbitoCoordinacion ambito) {
        return ambito.todas() || (n.concejoId != null && ambito.permiteConcejoId(n.concejoId));
    }

    private Map<String, Object> construirVista(Modelo m, AmbitoCoordinacion ambito) {
        boolean central = ambito.todas();
        Acumulador asturias = nuevo(m.siglas);
        Jornada jAsturias = new Jornada();
        Map<String, Integer> escanosAsturias = new TreeMap<>();
        m.siglas.forEach(s -> escanosAsturias.put(s, 0));
        List<Map<String, Object>> listaCircs = new ArrayList<>();

        for (NodoCirc nc : m.circs) {
            Acumulador totalCirc = nuevo(m.siglas);
            Jornada jCirc = new Jornada();
            List<Map<String, Object>> listaConcejos = new ArrayList<>();
            for (NodoConcejo n : nc.concejos) {
                if (!visible(n, ambito)) continue;
                totalCirc.sumar(n.total);
                jCirc.sumar(n.jornada);
                listaConcejos.add(n.json);
            }
            if (!central && listaConcejos.isEmpty()) continue;
            asturias.sumar(totalCirc);
            jAsturias.sumar(jCirc);

            Circunscripcion c = nc.circunscripcion;
            Map<String, Object> circ = new LinkedHashMap<>();
            circ.put("nombre", c.getNombre());
            circ.put("escanosEnJuego", c.getEscanos());
            circ.put("barrera", ServicioResultados.BARRERA);
            totalCirc.aMapa(circ);
            jCirc.aMapa(circ, totalCirc, etiquetaReferencia);
            if (central) {
                Map<String, Integer> votosInt = new LinkedHashMap<>();
                totalCirc.votos.forEach((s, v) -> votosInt.put(s, Math.toIntExact(v)));
                Dhondt.Detalle d = Dhondt.detalle(votosInt, Math.toIntExact(totalCirc.blancos), c.getEscanos(),
                        ServicioResultados.BARRERA);
                d.escanos().forEach((s, n) -> escanosAsturias.merge(s, n, Integer::sum));
                circ.put("reparto", reparto(d));
            } else {
                circ.put("reparto", null); // el reparto autonómico es de toda la circunscripción
            }
            circ.put("concejos", listaConcejos);
            listaCircs.add(circ);
        }

        List<Map<String, Object>> listaZonas = new ArrayList<>();
        for (NodoZona nz : m.zonas) {
            if (!ambito.permiteZona(nz.zona.getId())) continue;
            Acumulador a = nuevo(m.siglas);
            Jornada j = new Jornada();
            for (NodoConcejo n : nz.concejos) { a.sumar(n.total); j.sumar(n.jornada); }
            Map<String, Object> zm = new LinkedHashMap<>();
            zm.put("id", nz.zona.getId());
            zm.put("codigo", nz.zona.getCodigo());
            zm.put("nombre", nz.zona.getNombre());
            zm.put("orden", nz.zona.getOrden());
            a.aMapa(zm);
            j.aMapa(zm, a, etiquetaReferencia);
            zm.put("concejos", nz.legales.stream().map(c -> {
                Map<String, Object> cm = new LinkedHashMap<>();
                cm.put("ine", c.getIne());
                cm.put("nombre", c.getNombre());
                return cm;
            }).toList());
            listaZonas.add(zm);
        }

        Map<String, Object> panel = new LinkedHashMap<>();
        panel.put("version", m.clave.version());
        panel.put("generadoEn", Instant.now().toString());
        panel.put("perfil", central ? Perfil.COORDINACION.name() : Perfil.COORDINADOR_ZONA.name());
        panel.put("barreraConcejales", BARRERA_CONCEJALES);
        panel.put("candidaturas", m.candidaturas);
        if (central) {
            // Sin desglose por concejo (a las 14 y 18 h solo hay el avance global de Asturias): se compara con el
            // porcentaje global, no con el "justo" de los concejos que han informado.
            for (int i = 0; i < HORAS.size(); i++) {
                ParticipacionReferencia r = jAsturias.refCenso[i] == 0 ? m.refAsturias.get(HORAS.get(i)) : null;
                if (r != null) { jAsturias.refVotantes[i] = r.getVotantes(); jAsturias.refCenso[i] = r.getCenso(); }
            }
        }
        Map<String, Object> ast = new LinkedHashMap<>();
        asturias.aMapa(ast);
        jAsturias.aMapa(ast, asturias, etiquetaReferencia);
        if (central) ast.put("escanos", escanosAsturias);
        panel.put("asturias", ast);
        // Hemiciclo y reparto autonómico: solo para coordinación central (son de toda Asturias).
        panel.put("resultados", central ? Map.of("escanos", escanosAsturias) : null);
        panel.put("circunscripciones", listaCircs);
        panel.put("zonas", listaZonas);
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
