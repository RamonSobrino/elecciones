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

    public ServicioConsultas(InterventorRepository interventores, CandidaturaRepository candidaturas,
                             MesaRepository mesas, EnvioRepository envios) {
        this.interventores = interventores;
        this.candidaturas = candidaturas;
        this.mesas = mesas;
        this.envios = envios;
    }

    public record InterventorMesa(String nombre, String telefono) {}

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
        List<MesaSalida> lista = yo.getMesas().stream()
                .sorted(Comparator.comparing(Mesa::getCodigo))
                .map(m -> new MesaSalida(m.getCodigo(), m.getConcejo(), m.getCircunscripcion().getNombre(),
                        m.getColegio(), m.getCenso(), m.getLocalidad(), m.getDireccion(),
                        municipales.getOrDefault(m.getConcejo(), List.of())))
                .toList();
        List<CandidaturaSalida> cands = candidaturas.autonomicas().stream()
                .map(c -> new CandidaturaSalida(c.getSiglas(), c.getNombre(), c.getOrden()))
                .toList();
        return new MisMesasSalida(lista, cands);
    }

    @Transactional(readOnly = true)
    public List<MesaPendiente> mesasPendientes(TipoEnvio tipo) {
        List<Interventor> todos = interventores.findAll();
        return mesas.findAll().stream()
                .filter(m -> envios.ultimaVersion(m, tipo) == 0)
                .sorted(Comparator.comparing(Mesa::getCodigo))
                .map(m -> new MesaPendiente(m.getCodigo(), m.getConcejo(), m.getColegio(), m.getLocalidad(),
                        todos.stream()
                                .filter(i -> i.isActivo() && i.getMesas().stream().anyMatch(x -> x.getId().equals(m.getId())))
                                .sorted(Comparator.comparing(Interventor::getNombre))
                                .map(i -> new InterventorMesa(i.getNombre(), i.getTelefono()))
                                .toList()))
                .toList();
    }
}
