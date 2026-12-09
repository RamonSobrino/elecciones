package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

/** Incidencias comunicadas desde la mesa y su gestión por coordinación (central o de zona, según su ámbito). */
@Service
public class ServicioIncidencias {
    public static final int MAX_DESCRIPCION = 1000;

    private final IncidenciaRepository incidencias;
    private final IncidenciaHistorialRepository historial;
    private final ActaFotoRepository fotos;
    private final MesaRepository mesas;
    private final InterventorRepository interventores;
    private final ConcejoRepository concejos;
    private final ServicioEnvios envios;
    private final TransactionTemplate tx;

    public ServicioIncidencias(IncidenciaRepository incidencias, IncidenciaHistorialRepository historial,
                               ActaFotoRepository fotos, MesaRepository mesas,
                               InterventorRepository interventores, ConcejoRepository concejos, ServicioEnvios envios,
                               TransactionTemplate tx) {
        this.incidencias = incidencias;
        this.historial = historial;
        this.fotos = fotos;
        this.mesas = mesas;
        this.interventores = interventores;
        this.concejos = concejos;
        this.envios = envios;
        this.tx = tx;
    }

    public record Resultado(Incidencia incidencia, String mesa, boolean duplicada) {}

    public Resultado crear(IncidenciaEntrada e, Interventor yo) {
        Mesa mesa = mesas.findByCodigo(e.mesa())
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + e.mesa() + " no existe."));
        envios.comprobarPermiso(yo, mesa);

        var previa = incidencias.findByUuidCliente(e.uuidCliente());
        if (previa.isPresent()) return duplicada(previa.get(), mesa, yo, e);

        List<String> errores = new ArrayList<>();
        CategoriaIncidencia categoria = enumerado(CategoriaIncidencia.class, e.categoria(), "categoría", errores);
        GravedadIncidencia gravedad = enumerado(GravedadIncidencia.class, e.gravedad(), "gravedad", errores);
        String descripcion = e.descripcion() == null ? "" : e.descripcion().trim();
        if (descripcion.isEmpty()) errores.add("La descripción es obligatoria.");
        else if (descripcion.length() > MAX_DESCRIPCION) {
            errores.add("La descripción no puede pasar de " + MAX_DESCRIPCION + " caracteres.");
        }
        if (!errores.isEmpty()) throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, errores);

        try {
            Incidencia guardada = tx.execute(s -> {
                OffsetDateTime ahora = OffsetDateTime.now();
                Interventor autor = interventores.getReferenceById(yo.getId());
                Incidencia i = incidencias.saveAndFlush(new Incidencia(e.uuidCliente(), mesa, autor, categoria, gravedad,
                        descripcion, e.creadoEnMovil(), ahora));
                historial.save(new IncidenciaHistorial(i, EstadoIncidencia.ABIERTA, null, autor, ahora));
                return i;
            });
            return new Resultado(guardada, mesa.getCodigo(), false);
        } catch (DataIntegrityViolationException ex) {
            return duplicada(incidencias.findByUuidCliente(e.uuidCliente()).orElseThrow(() -> ex), mesa, yo, e);
        }
    }

    private Resultado duplicada(Incidencia previa, Mesa mesa, Interventor yo, IncidenciaEntrada e) {
        boolean mismo = previa.getMesa().getId().equals(mesa.getId())
                && previa.getInterventor().getId().equals(yo.getId())
                && previa.getCategoria().name().equals(e.categoria() == null ? "" : e.categoria().trim())
                && previa.getGravedad().name().equals(e.gravedad() == null ? "" : e.gravedad().trim())
                && previa.getDescripcion().equals(e.descripcion() == null ? "" : e.descripcion().trim());
        if (!mismo) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de incidencia ya se usó para otros datos.");
        }
        return new Resultado(previa, mesa.getCodigo(), true);
    }

    /** Incidencias del usuario con la última nota de coordinación. */
    @Transactional(readOnly = true)
    public List<MiIncidencia> deUsuario(Long interventorId) {
        List<Incidencia> lista = incidencias.deUsuario(interventorId);
        if (lista.isEmpty()) return List.of();
        List<Long> ids = lista.stream().map(Incidencia::getId).toList();
        Map<Long, String> notas = new HashMap<>();
        for (IncidenciaHistorial h : incidencias.historial(ids)) {
            if (h.getNota() != null && !h.getNota().isBlank() && h.getUsuario().isCoordinacion()) {
                notas.put(h.getIncidencia().getId(), h.getNota()); // orden cronológico: queda la última
            }
        }
        Map<Long, Integer> nFotos = contarFotos();
        return lista.stream().map(i -> new MiIncidencia(i.getId(), i.getUuidCliente(), i.getMesa().getCodigo(),
                i.getCategoria().name(), i.getGravedad().name(), i.getDescripcion(), i.getEstado().name(),
                notas.get(i.getId()), i.getRecibidaEn(), i.getActualizadaEn(), nFotos.getOrDefault(i.getId(), 0))).toList();
    }

    public record Filtro(String estado, String gravedad, Long zona, String concejo, String mesa) {}

    /** Incidencias del ámbito: abiertas primero, luego por gravedad (alta primero) y fecha (recientes primero). */
    @Transactional(readOnly = true)
    public List<IncidenciaListada> listar(Filtro f, AmbitoCoordinacion ambito) {
        EstadoIncidencia estado = f.estado() == null || f.estado().isBlank() ? null
                : enumerado(EstadoIncidencia.class, f.estado(), "estado");
        GravedadIncidencia gravedad = f.gravedad() == null || f.gravedad().isBlank() ? null
                : enumerado(GravedadIncidencia.class, f.gravedad(), "gravedad");
        List<Concejo> todos = concejos.todosConZona();
        Set<String> deZona = null;
        if (f.zona() != null) {
            if (!ambito.permiteZona(f.zona())) throw AmbitoCoordinacion.fuera();
            deZona = todos.stream().filter(c -> c.getZona() != null && c.getZona().getId().equals(f.zona()))
                    .map(Concejo::getNombre).collect(Collectors.toSet());
        }
        String nombreConcejo = null;
        if (f.concejo() != null && !f.concejo().isBlank()) {
            Concejo c = todos.stream().filter(x -> x.getIne().equals(f.concejo().trim())).findFirst().orElse(null);
            if (c != null) ambito.exigirConcejo(c.getNombre());
            nombreConcejo = c == null ? "\u0000" : c.getNombre();
        }
        final Set<String> zonaNombres = deZona;
        final String concejoFiltro = nombreConcejo;
        List<Incidencia> lista = incidencias.todas().stream()
                .filter(i -> ambito.permiteMesa(i.getMesa()))
                .filter(i -> estado == null || i.getEstado() == estado)
                .filter(i -> gravedad == null || i.getGravedad() == gravedad)
                .filter(i -> zonaNombres == null || zonaNombres.contains(i.getMesa().getConcejo()))
                .filter(i -> concejoFiltro == null || i.getMesa().getConcejo().equals(concejoFiltro))
                .filter(i -> f.mesa() == null || f.mesa().isBlank() || i.getMesa().getCodigo().equals(f.mesa().trim()))
                .sorted(Comparator.comparing((Incidencia i) -> i.getEstado().ordinal())
                        .thenComparing(i -> -i.getGravedad().ordinal())
                        .thenComparing(Incidencia::getRecibidaEn, Comparator.reverseOrder())
                        .thenComparing(Incidencia::getId, Comparator.reverseOrder()))
                .toList();
        return aListadas(lista, todos);
    }

    @Transactional
    public IncidenciaListada cambiar(Long id, IncidenciaCambio c, Interventor yo, AmbitoCoordinacion ambito) {
        Incidencia i = incidencias.findById(id)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe la incidencia " + id + "."));
        ambito.exigirMesa(i.getMesa());
        EstadoIncidencia estado = enumerado(EstadoIncidencia.class, c.estado(), "estado");
        String nota = c.nota() == null || c.nota().isBlank() ? null : c.nota().trim();
        if (estado == i.getEstado() && nota == null) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "No hay ningún cambio de estado ni nota que guardar.");
        }
        OffsetDateTime ahora = OffsetDateTime.now();
        i.cambiarEstado(estado, ahora);
        incidencias.save(i);
        historial.save(new IncidenciaHistorial(i, estado, nota, interventores.getReferenceById(yo.getId()), ahora));
        historial.flush();
        return aListadas(List.of(i), concejos.todosConZona()).get(0);
    }

    private List<IncidenciaListada> aListadas(List<Incidencia> lista, List<Concejo> todos) {
        if (lista.isEmpty()) return List.of();
        Map<String, Concejo> porNombre = new HashMap<>();
        todos.forEach(c -> porNombre.put(c.getNombre(), c));
        Map<Long, List<HistorialIncidencia>> hist = new HashMap<>();
        for (IncidenciaHistorial h : incidencias.historial(lista.stream().map(Incidencia::getId).toList())) {
            hist.computeIfAbsent(h.getIncidencia().getId(), k -> new ArrayList<>())
                    .add(new HistorialIncidencia(h.getEstado().name(), h.getNota(), h.getUsuario().getUsuario(),
                            h.getUsuario().getNombreCompleto(), h.getEn()));
        }
        Map<Long, Integer> nFotos = contarFotos();
        return lista.stream().map(i -> {
            Concejo c = porNombre.get(i.getMesa().getConcejo());
            Zona z = c == null ? null : c.getZona();
            Interventor u = i.getInterventor();
            return new IncidenciaListada(i.getId(), i.getUuidCliente(), i.getMesa().getCodigo(), i.getMesa().getConcejo(),
                    z == null ? null : z.getNombre(), z == null ? null : z.getId(), i.getCategoria().name(),
                    i.getGravedad().name(), i.getDescripcion(), i.getEstado().name(), u.getUsuario(),
                    u.getNombreCompleto(), u.getTelefono(), i.getRecibidaEn(), i.getActualizadaEn(),
                    nFotos.getOrDefault(i.getId(), 0), hist.getOrDefault(i.getId(), List.of()));
        }).toList();
    }

    private Map<Long, Integer> contarFotos() {
        Map<Long, Integer> r = new HashMap<>();
        for (Object[] f : fotos.contarPorIncidencia()) r.put((Long) f[0], Math.toIntExact((Long) f[1]));
        return r;
    }

    private static <E extends Enum<E>> E enumerado(Class<E> tipo, String texto, String campo) {
        List<String> errores = new ArrayList<>();
        E v = enumerado(tipo, texto, campo, errores);
        if (v == null) throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, errores);
        return v;
    }

    private static <E extends Enum<E>> E enumerado(Class<E> tipo, String texto, String campo, List<String> errores) {
        if (texto != null) {
            try {
                return Enum.valueOf(tipo, texto.trim());
            } catch (IllegalArgumentException ignorada) {
                // se informa abajo
            }
        }
        errores.add("El campo " + campo + " no es válido (" + Arrays.stream(tipo.getEnumConstants())
                .map(Enum::name).collect(Collectors.joining(", ")) + ").");
        return null;
    }
}
