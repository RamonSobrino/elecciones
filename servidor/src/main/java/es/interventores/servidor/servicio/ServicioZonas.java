package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import java.util.*;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Zonas de coordinación: consulta (cada coordinador ve las suyas) y edición (solo coordinación central). */
@Service
public class ServicioZonas {
    private static final Logger log = LoggerFactory.getLogger(ServicioZonas.class);

    private final ZonaRepository zonas;
    private final ConcejoRepository concejos;
    private final MesaRepository mesas;
    private final ServicioAmbito ambitos;
    private final ServicioPanel panel;

    public ServicioZonas(ZonaRepository zonas, ConcejoRepository concejos, MesaRepository mesas,
                         ServicioAmbito ambitos, ServicioPanel panel) {
        this.zonas = zonas;
        this.concejos = concejos;
        this.mesas = mesas;
        this.ambitos = ambitos;
        this.panel = panel;
    }

    @Transactional(readOnly = true)
    public List<ZonaSalida> listar(AmbitoCoordinacion ambito) {
        Map<Long, List<Concejo>> concejosDeZona = new HashMap<>();
        for (Concejo c : concejos.todosConZona()) {
            if (c.getZona() != null) concejosDeZona.computeIfAbsent(c.getZona().getId(), k -> new ArrayList<>()).add(c);
        }
        Map<String, Long> mesasPorConcejo = new HashMap<>();
        for (Object[] f : mesas.resumenPorConcejo()) mesasPorConcejo.put((String) f[0], (Long) f[2]);
        Map<Long, List<ZonaCoordinador>> coordinadores = new HashMap<>();
        for (Object[] f : zonas.coordinadoresPorZona()) {
            Interventor i = (Interventor) f[1];
            coordinadores.computeIfAbsent((Long) f[0], k -> new ArrayList<>())
                    .add(new ZonaCoordinador(i.getId(), i.getUsuario(), i.getNombreCompleto()));
        }
        List<ZonaSalida> salida = new ArrayList<>();
        for (Zona z : zonas.findAllByOrderByOrdenAscNombreAsc()) {
            if (!ambito.permiteZona(z.getId())) continue;
            List<Concejo> cs = new ArrayList<>(concejosDeZona.getOrDefault(z.getId(), List.of()));
            cs.sort(Comparator.comparing(Concejo::getNombre));
            long numMesas = cs.stream().mapToLong(c -> mesasPorConcejo.getOrDefault(c.getNombre(), 0L)).sum();
            salida.add(new ZonaSalida(z.getId(), z.getCodigo(), z.getNombre(), z.getOrden(),
                    cs.stream().map(c -> new ZonaConcejo(c.getId(), c.getIne(), c.getNombre())).toList(),
                    coordinadores.getOrDefault(z.getId(), List.of()), numMesas));
        }
        return salida;
    }

    @Transactional
    public ZonaSalida crear(ZonaNueva e) {
        String codigo = e.codigo().trim();
        String nombre = e.nombre().trim();
        if (zonas.findByCodigo(codigo).isPresent()) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe una zona con el código " + codigo + ".");
        }
        if (zonas.findByNombre(nombre).isPresent()) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe una zona con el nombre " + nombre + ".");
        }
        int orden = zonas.findAll().stream().mapToInt(Zona::getOrden).max().orElse(0) + 1;
        Zona z;
        try {
            z = zonas.saveAndFlush(new Zona(codigo, nombre, orden));
        } catch (DataIntegrityViolationException ex) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe una zona con ese código o nombre.");
        }
        cambio();
        return new ZonaSalida(z.getId(), z.getCodigo(), z.getNombre(), z.getOrden(), List.of(), List.of(), 0);
    }

    @Transactional
    public ZonaSalida editar(Long id, ZonaEdicion e) {
        Zona z = buscar(id);
        String nombre = e.nombre().trim();
        Optional<Zona> otra = zonas.findByNombre(nombre);
        if (otra.isPresent() && !otra.get().getId().equals(id)) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe una zona con el nombre " + nombre + ".");
        }
        z.setNombre(nombre);
        if (e.orden() != null) z.setOrden(e.orden());
        zonas.saveAndFlush(z);
        cambio();
        return listar(AmbitoCoordinacion.central()).stream().filter(x -> x.id().equals(id)).findFirst().orElseThrow();
    }

    /** Mueve esos concejos a la zona (los quita de la que tuvieran). */
    @Transactional
    public ZonaSalida moverConcejos(Long id, List<Long> concejoIds) {
        Zona z = buscar(id);
        Set<Long> pedidos = new LinkedHashSet<>(concejoIds);
        List<Concejo> encontrados = concejos.findAllById(pedidos);
        if (encontrados.size() != pedidos.size()) {
            Set<Long> conocidos = encontrados.stream().map(Concejo::getId).collect(Collectors.toSet());
            String faltan = pedidos.stream().filter(c -> !conocidos.contains(c)).map(String::valueOf)
                    .collect(Collectors.joining(", "));
            throw new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe el concejo " + faltan + ".");
        }
        encontrados.forEach(c -> c.setZona(z));
        concejos.saveAllAndFlush(encontrados);
        cambio();
        return listar(AmbitoCoordinacion.central()).stream().filter(x -> x.id().equals(id)).findFirst().orElseThrow();
    }

    /** Solo se borra una zona sin concejos; sus coordinadores dejan de tenerla. */
    @Transactional
    public void borrar(Long id) {
        Zona z = buscar(id);
        if (concejos.contarDeZona(id) > 0) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "La zona " + z.getNombre() + " tiene concejos: muévelos antes de borrarla.");
        }
        zonas.quitarCoordinadores(id);
        zonas.delete(z);
        zonas.flush();
        cambio();
    }

    /** Vuelve a la asignación de las Juntas Electorales de Zona (nombres, orden y concejos de las 18 zonas). */
    @Transactional
    public List<ZonaSalida> restablecer() {
        List<CatalogoZonas.Fila> filas = CatalogoZonas.leer();
        if (filas.isEmpty()) {
            throw new ErrorDeDatos(HttpStatus.SERVICE_UNAVAILABLE, "No se encuentra el fichero de zonas por defecto.");
        }
        Map<String, Zona> porCodigo = new HashMap<>();
        zonas.findAll().forEach(z -> porCodigo.put(z.getCodigo(), z));
        // Nombres de las zonas por defecto: si otra zona (creada o renombrada a mano) ya los usa, se le quita.
        for (CatalogoZonas.Fila f : filas) {
            Zona yo = porCodigo.get(f.codigo());
            Optional<Zona> otra = zonas.findByNombre(f.nombre());
            if (otra.isPresent() && (yo == null || !otra.get().getId().equals(yo.getId()))
                    && !esDefecto(otra.get(), filas)) {
                otra.get().setNombre(otra.get().getNombre() + " (personalizada)");
                zonas.saveAndFlush(otra.get());
            }
        }
        for (CatalogoZonas.Fila f : filas) {
            if (porCodigo.containsKey(f.codigo())) continue;
            porCodigo.put(f.codigo(), zonas.save(new Zona(f.codigo(), f.nombre(), f.orden())));
        }
        zonas.flush();
        // Las zonas por defecto pueden haberse renombrado entre sí (p. ej. intercambiando nombres): dos pasos.
        Set<String> codigosDefecto = new LinkedHashSet<>();
        filas.forEach(f -> codigosDefecto.add(f.codigo()));
        Map<String, CatalogoZonas.Fila> unaPorZona = new LinkedHashMap<>();
        filas.forEach(f -> unaPorZona.putIfAbsent(f.codigo(), f));
        for (String codigo : codigosDefecto) {
            Zona z = porCodigo.get(codigo);
            z.setNombre("tmp-" + z.getId());
        }
        zonas.flush();
        for (String codigo : codigosDefecto) {
            Zona z = porCodigo.get(codigo);
            z.setNombre(unaPorZona.get(codigo).nombre());
            z.setOrden(unaPorZona.get(codigo).orden());
        }
        zonas.flush();
        Map<String, Concejo> porIne = new HashMap<>();
        concejos.findAll().forEach(c -> porIne.put(c.getIne(), c));
        Set<String> enCsv = new HashSet<>();
        for (CatalogoZonas.Fila f : filas) {
            Concejo c = porIne.get(f.ine());
            if (c == null) continue;
            enCsv.add(f.ine());
            c.setZona(porCodigo.get(f.codigo()));
        }
        porIne.values().stream().filter(c -> !enCsv.contains(c.getIne())).forEach(c -> c.setZona(null));
        concejos.saveAllAndFlush(porIne.values());
        cambio();
        return listar(AmbitoCoordinacion.central());
    }

    private static boolean esDefecto(Zona z, List<CatalogoZonas.Fila> filas) {
        return filas.stream().anyMatch(f -> f.codigo().equals(z.getCodigo()));
    }

    /**
     * Al arrancar: si no hay zonas crea las 18 del CSV y asigna cada concejo por su INE; después asigna solo los
     * concejos sin zona que estén en el CSV (a la zona de ese código si existe). Nunca deshace lo editado.
     */
    @Transactional
    public void inicializar() {
        List<CatalogoZonas.Fila> filas = CatalogoZonas.leer();
        if (filas.isEmpty()) {
            log.warn("Zonas: no se encuentra {}", CatalogoZonas.RECURSO);
            return;
        }
        Map<String, Zona> porCodigo = new HashMap<>();
        if (zonas.count() == 0) {
            for (CatalogoZonas.Fila f : filas) {
                porCodigo.computeIfAbsent(f.codigo(), k -> zonas.save(new Zona(f.codigo(), f.nombre(), f.orden())));
            }
            log.info("Zonas: creadas las {} Juntas Electorales de Zona", porCodigo.size());
        } else {
            zonas.findAll().forEach(z -> porCodigo.put(z.getCodigo(), z));
        }
        Map<String, Concejo> sinZona = new HashMap<>();
        concejos.todosConZona().stream().filter(c -> c.getZona() == null).forEach(c -> sinZona.put(c.getIne(), c));
        int asignados = 0;
        for (CatalogoZonas.Fila f : filas) {
            Concejo c = sinZona.get(f.ine());
            Zona z = porCodigo.get(f.codigo());
            if (c == null || z == null) continue;
            c.setZona(z);
            asignados++;
        }
        concejos.saveAll(sinZona.values());
        if (asignados > 0) log.info("Zonas: asignados {} concejos sin zona", asignados);
        ambitos.invalidar();
    }

    private Zona buscar(Long id) {
        return zonas.findById(id).orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe la zona " + id + "."));
    }

    private void cambio() {
        ambitos.invalidar();
        panel.invalidar();
    }
}
