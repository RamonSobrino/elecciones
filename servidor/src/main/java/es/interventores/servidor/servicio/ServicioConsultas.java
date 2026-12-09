package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Consultas de lectura que recorren relaciones perezosas (por eso van dentro de una transacción). */
@Service
public class ServicioConsultas {
    private final InterventorRepository interventores;
    private final CandidaturaRepository candidaturas;
    private final MesaRepository mesas;
    private final EnvioRepository envios;
    private final ActaFotoRepository actas;
    private final ConstitucionMesaRepository constituciones;

    public ServicioConsultas(InterventorRepository interventores, CandidaturaRepository candidaturas,
                             MesaRepository mesas, EnvioRepository envios,
                             ActaFotoRepository actas, ConstitucionMesaRepository constituciones) {
        this.constituciones = constituciones;
        this.interventores = interventores;
        this.candidaturas = candidaturas;
        this.mesas = mesas;
        this.envios = envios;
        this.actas = actas;
    }

    /** Contacto de una mesa: su interventor o un apoderado de su concejo ({@code perfil}). */
    public record InterventorMesa(String nombre, String telefono, Perfil perfil) {}

    public record MesaPendiente(String codigo, String concejo, String colegio, String localidad,
                                List<InterventorMesa> interventores) {}

    @Transactional(readOnly = true)
    public MisMesasSalida misMesas(Long interventorId) {
        Interventor yo = interventores.findById(interventorId).orElseThrow();
        Map<String, List<CandidaturaSalida>> municipales = new HashMap<>();
        for (Candidatura c : candidaturas.todasMunicipales()) {
            municipales.computeIfAbsent(c.getConcejo().getNombre(), k -> new ArrayList<>())
                    .add(new CandidaturaSalida(c.getSiglas(), c.getNombre(), c.getOrden()));
        }
        // Un apoderado ve todas las mesas de sus concejos (una consulta de conjunto); el resto, las asignadas.
        List<ConcejoRef> concejosApoderado = List.of();
        Collection<Mesa> susMesas = yo.getMesas();
        if (yo.getPerfil() == Perfil.APODERADO) {
            concejosApoderado = yo.getConcejos().stream()
                    .sorted(Comparator.comparing(Concejo::getNombre))
                    .map(c -> new ConcejoRef(c.getIne(), c.getNombre())).toList();
            susMesas = yo.getConcejos().isEmpty() ? List.of()
                    : mesas.deConcejos(yo.getConcejos().stream().map(Concejo::getNombre).toList());
        }
        // Lo que coordinación tiene fijado en mis mesas: una consulta de conjunto para todas.
        Map<Long, Map<TipoEnvio, EnvioVigente>> fijados = new HashMap<>();
        for (EnvioVigente e : envios.vigentesDeCoordinacion(susMesas.stream().map(Mesa::getId).toList())) {
            fijados.computeIfAbsent(e.mesaId(), k -> new EnumMap<>(TipoEnvio.class)).put(e.tipo(), e);
        }
        // Fotos de actas que ya subió este usuario, por mesa y tipo: una consulta de conjunto.
        Map<Long, Map<TipoDocumento, Long>> fotos = new HashMap<>();
        for (Object[] f : actas.contarDeUsuario(yo.getId())) {
            fotos.computeIfAbsent((Long) f[0], k -> new EnumMap<>(TipoDocumento.class)).put((TipoDocumento) f[1], (Long) f[2]);
        }
        // Constitución vigente de mis mesas: una consulta de conjunto.
        Map<Long, ConstitucionMesa> constitucion = new HashMap<>();
        List<Long> idsMesas = susMesas.stream().map(Mesa::getId).toList();
        if (!idsMesas.isEmpty()) {
            for (ConstitucionMesa c : constituciones.vigentesDe(idsMesas)) constitucion.put(c.getMesa().getId(), c);
        }
        List<MesaSalida> lista = susMesas.stream()
                .sorted(Comparator.comparing(Mesa::getCodigo))
                .map(m -> new MesaSalida(m.getCodigo(), m.getConcejo(), m.getCircunscripcion().getNombre(),
                        m.getColegio(), m.getCenso(), m.getLocalidad(), m.getDireccion(),
                        municipales.getOrDefault(m.getConcejo(), List.of()),
                        fijados.getOrDefault(m.getId(), Map.of()).keySet().stream().map(Enum::name).toList(),
                        datosCoordinacion(fijados.getOrDefault(m.getId(), Map.of())),
                        contadorActas(fotos.getOrDefault(m.getId(), Map.of())),
                        constitucionSalida(constitucion.get(m.getId()))))
                .toList();
        List<CandidaturaSalida> cands = candidaturas.autonomicas().stream()
                .map(c -> new CandidaturaSalida(c.getSiglas(), c.getNombre(), c.getOrden()))
                .toList();
        return new MisMesasSalida(yo.getPerfil(), concejosApoderado, lista, cands);
    }

    /** Un contador por tipo de documento (ESCRUTINIO, ESCRUTINIO_MUNICIPAL, CONSTITUCION, INCIDENCIA, OTRO); 0 si no hay. */
    private static Map<String, Integer> contadorActas(Map<TipoDocumento, Long> fotos) {
        Map<String, Integer> r = new LinkedHashMap<>();
        for (TipoDocumento t : TipoDocumento.values()) r.put(t.name(), fotos.getOrDefault(t, 0L).intValue());
        return r;
    }

    private static ConstitucionSalida constitucionSalida(ConstitucionMesa c) {
        if (c == null) return null;
        return new ConstitucionSalida(c.isConstituida(), c.getHora() == null ? null : c.getHora().format(ServicioConstitucion.HORA),
                c.getObservaciones(), c.isCoordinacion());
    }

    private static Map<String, DatoCoordinacion> datosCoordinacion(Map<TipoEnvio, EnvioVigente> fijados) {
        Map<String, DatoCoordinacion> r = new LinkedHashMap<>();
        fijados.forEach((tipo, e) -> r.put(tipo.name(),
                new DatoCoordinacion(e.votantes(), e.votosBlancos(), e.votosNulos(), new LinkedHashMap<>(e.votos()))));
        return r;
    }

    /** Tipo de la lista de pendientes: los datos de un envío más la constitución de la mesa. */
    public static final String TIPO_CONSTITUCION = "CONSTITUCION";

    @Transactional(readOnly = true)
    public List<MesaPendiente> mesasPendientes(String tipoTexto, AmbitoCoordinacion ambito) {
        TipoEnvio tipo = null;
        if (!TIPO_CONSTITUCION.equals(tipoTexto)) {
            try {
                tipo = TipoEnvio.valueOf(tipoTexto);
            } catch (IllegalArgumentException | NullPointerException e) {
                throw new ErrorDeDatos(org.springframework.http.HttpStatus.BAD_REQUEST,
                        "El tipo debe ser PARTICIPACION_12, PARTICIPACION_14, PARTICIPACION_16, PARTICIPACION_18, "
                                + "ESCRUTINIO, ESCRUTINIO_MUNICIPAL o CONSTITUCION.");
            }
        }
        // Mesas que ya tienen el dato (una consulta de conjunto en vez de una por mesa).
        Set<Long> conDato = new HashSet<>(tipo == null ? constituciones.mesasConDato() : envios.mesasConDato(tipo));
        // Contactos en dos consultas de conjunto: interventores por mesa y apoderados por concejo.
        Map<Long, List<Interventor>> interventoresPorMesa = new HashMap<>();
        for (Object[] f : interventores.activosPorMesa()) {
            interventoresPorMesa.computeIfAbsent((Long) f[0], k -> new ArrayList<>()).add((Interventor) f[1]);
        }
        Map<String, List<Interventor>> apoderadosPorConcejo = new HashMap<>();
        for (Object[] f : interventores.apoderadosActivosPorConcejo()) {
            apoderadosPorConcejo.computeIfAbsent((String) f[0], k -> new ArrayList<>()).add((Interventor) f[1]);
        }
        List<Mesa> candidatas = ambito.todas() ? mesas.findAll()
                : ambito.concejoNombres().isEmpty() ? List.<Mesa>of() : mesas.deConcejos(ambito.concejoNombres());
        return candidatas.stream()
                .filter(m -> !conDato.contains(m.getId()))
                .sorted(Comparator.comparing(Mesa::getCodigo))
                .map(m -> {
                    List<Interventor> contactos = new ArrayList<>(interventoresPorMesa.getOrDefault(m.getId(), List.of()));
                    contactos.sort(Comparator.comparing(Interventor::getNombre));
                    List<Interventor> apoderados = new ArrayList<>(apoderadosPorConcejo.getOrDefault(m.getConcejo(), List.of()));
                    apoderados.sort(Comparator.comparing(Interventor::getNombre));
                    contactos.addAll(apoderados);
                    return new MesaPendiente(m.getCodigo(), m.getConcejo(), m.getColegio(), m.getLocalidad(),
                            contactos.stream()
                                    .map(i -> new InterventorMesa(i.getNombreCompleto(), i.getTelefono(), i.getPerfil()))
                                    .toList());
                })
                .toList();
    }
}
