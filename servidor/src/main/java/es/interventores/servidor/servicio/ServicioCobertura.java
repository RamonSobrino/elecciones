package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.MesaCobertura;
import es.interventores.servidor.api.Dtos.PersonaContacto;
import es.interventores.servidor.dominio.*;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Lista de mesas con su semáforo de cobertura y a quién llamar (consultas de conjunto, sin N+1). */
@Service
public class ServicioCobertura {
    private final MesaRepository mesas;
    private final InterventorRepository interventores;
    private final ConstitucionMesaRepository constituciones;
    private final ConcejoRepository concejos;
    private final JornadaConfig jornada;

    public ServicioCobertura(MesaRepository mesas, InterventorRepository interventores,
                             ConstitucionMesaRepository constituciones, ConcejoRepository concejos,
                             JornadaConfig jornada) {
        this.mesas = mesas;
        this.interventores = interventores;
        this.constituciones = constituciones;
        this.concejos = concejos;
        this.jornada = jornada;
    }

    /** Rojas primero, luego ámbar y verdes; dentro de cada estado, por código de mesa. */
    @Transactional(readOnly = true)
    public List<MesaCobertura> listar(Long zona, String ine, String estadoTexto, AmbitoCoordinacion ambito) {
        Cobertura filtro = null;
        if (estadoTexto != null && !estadoTexto.isBlank()) {
            try {
                filtro = Cobertura.valueOf(estadoTexto.trim().toUpperCase(Locale.ROOT));
            } catch (IllegalArgumentException e) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "El estado debe ser VERDE, AMBAR o ROJO.");
            }
        }
        List<Concejo> todos = concejos.todosConZona();
        Set<String> nombres = null; // null = todos los concejos
        if (!ambito.todas()) {
            nombres = todos.stream().filter(c -> ambito.permiteConcejoId(c.getId())).map(Concejo::getNombre).collect(Collectors.toSet());
        }
        if (zona != null) {
            if (!ambito.permiteZona(zona)) throw AmbitoCoordinacion.fuera();
            Set<String> deZona = todos.stream().filter(c -> c.getZona() != null && c.getZona().getId().equals(zona))
                    .map(Concejo::getNombre).collect(Collectors.toSet());
            if (nombres == null) nombres = deZona; else nombres.retainAll(deZona);
        }
        if (ine != null && !ine.isBlank()) {
            Concejo c = todos.stream().filter(x -> x.getIne().equals(ine.trim())).findFirst().orElse(null);
            if (c != null) ambito.exigirConcejo(c.getNombre());
            Set<String> uno = c == null ? Set.of() : Set.of(c.getNombre());
            if (nombres == null) nombres = new HashSet<>(uno); else nombres.retainAll(uno);
        }
        List<Mesa> lista = nombres == null ? mesas.todasConCircunscripcion()
                : nombres.isEmpty() ? List.of() : mesas.deConcejos(nombres);

        Map<String, Concejo> porNombre = new HashMap<>();
        todos.forEach(c -> porNombre.put(c.getNombre(), c));
        Map<Long, List<Interventor>> deMesa = new HashMap<>();
        for (Object[] f : interventores.activosPorMesa()) {
            deMesa.computeIfAbsent((Long) f[0], k -> new ArrayList<>()).add((Interventor) f[1]);
        }
        Map<String, List<Interventor>> apoderados = new HashMap<>();
        for (Object[] f : interventores.apoderadosActivosPorConcejo()) {
            apoderados.computeIfAbsent((String) f[0], k -> new ArrayList<>()).add((Interventor) f[1]);
        }
        Map<Long, Boolean> constituida = new HashMap<>();
        for (ConstitucionMesa c : constituciones.vigentes()) constituida.put(c.getMesa().getId(), c.isConstituida());

        final Cobertura filtroEstado = filtro;
        List<MesaCobertura> salida = new ArrayList<>();
        for (Mesa m : lista) {
            List<Interventor> ints = deMesa.getOrDefault(m.getId(), List.of());
            List<Interventor> apos = apoderados.getOrDefault(m.getConcejo(), List.of());
            int entrados = (int) ints.stream().filter(i -> jornada.haEntrado(i.getUltimoAcceso())).count();
            Cobertura.Estado e = Cobertura.clasificar(Boolean.TRUE.equals(constituida.get(m.getId())), ints.size(),
                    entrados, !apos.isEmpty());
            if (filtroEstado != null && e.cobertura() != filtroEstado) continue;
            Concejo c = porNombre.get(m.getConcejo());
            salida.add(new MesaCobertura(m.getCodigo(), m.getConcejo(),
                    c == null || c.getZona() == null ? null : c.getZona().getNombre(), m.getColegio(), m.getLocalidad(),
                    e.cobertura().name(), e.motivo(), contactos(ints), contactos(apos)));
        }
        salida.sort(Comparator.comparing((MesaCobertura x) -> Cobertura.valueOf(x.estado()).ordinal(), Comparator.reverseOrder())
                .thenComparing(MesaCobertura::mesa));
        return salida;
    }

    private List<PersonaContacto> contactos(List<Interventor> lista) {
        return lista.stream().sorted(Comparator.comparing(Interventor::getNombre))
                .map(i -> new PersonaContacto(i.getUsuario(), i.getNombreCompleto(), i.getTelefono(), i.getUltimoAcceso(),
                        jornada.haEntrado(i.getUltimoAcceso())))
                .toList();
    }
}
