package es.interventores.servidor.servicio;

import es.interventores.servidor.api.Dtos.*;
import es.interventores.servidor.dominio.*;
import jakarta.persistence.criteria.Predicate;
import java.security.SecureRandom;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Gestión de usuarios (interventores y apoderados) por parte de coordinación. */
@Service
public class ServicioUsuarios {
    /** Sin caracteres ambiguos (0/O, 1/l/I) para que se pueda dictar o copiar a mano. */
    private static final String ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
    static final int LONGITUD_PASSWORD = 10;
    static final int TAMANO_MAXIMO = 200;

    private final InterventorRepository usuarios;
    private final MesaRepository mesas;
    private final ConcejoRepository concejos;
    private final PasswordEncoder encoder;
    private final CanalPassword canal;
    private final SecureRandom aleatorio = new SecureRandom();

    public ServicioUsuarios(InterventorRepository usuarios, MesaRepository mesas, ConcejoRepository concejos,
                            PasswordEncoder encoder, CanalPassword canal) {
        this.usuarios = usuarios;
        this.mesas = mesas;
        this.concejos = concejos;
        this.encoder = encoder;
        this.canal = canal;
    }

    /** Clave temporal aleatoria y legible de 10 caracteres. */
    String generarPassword() {
        StringBuilder sb = new StringBuilder(LONGITUD_PASSWORD);
        for (int i = 0; i < LONGITUD_PASSWORD; i++) sb.append(ALFABETO.charAt(aleatorio.nextInt(ALFABETO.length())));
        return sb.toString();
    }

    @Transactional(readOnly = true)
    public PaginaUsuarios listar(Perfil perfil, String q, String concejo, int pagina, int tamano) {
        // El filtro por concejo se resuelve antes con dos consultas simples de ids.
        Set<Long> idsConcejo = null;
        if (concejo != null && !concejo.isBlank()) {
            idsConcejo = new HashSet<>();
            Concejo c = concejos.findByIne(concejo.trim()).orElse(null);
            if (c != null) {
                idsConcejo.addAll(usuarios.idsInterventoresDeConcejo(c.getNombre()));
                idsConcejo.addAll(usuarios.idsApoderadosDeConcejo(c.getIne()));
            }
        }
        final Set<Long> ids = idsConcejo;
        Specification<Interventor> spec = (raiz, consulta, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (perfil != null) p.add(cb.equal(raiz.get("perfil"), perfil));
            else p.add(cb.notEqual(raiz.get("perfil"), Perfil.COORDINACION));
            if (q != null && !q.isBlank()) {
                String patron = "%" + q.trim().toLowerCase().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
                List<Predicate> o = new ArrayList<>();
                for (String campo : List.of("usuario", "nombre", "apellidos", "dni", "telefono", "email")) {
                    o.add(cb.like(cb.lower(cb.coalesce(raiz.<String>get(campo), "")), patron, '\\'));
                }
                p.add(cb.or(o.toArray(new Predicate[0])));
            }
            if (ids != null) p.add(ids.isEmpty() ? cb.disjunction() : raiz.get("id").in(ids));
            return cb.and(p.toArray(new Predicate[0]));
        };
        int tam = Math.max(1, Math.min(tamano, TAMANO_MAXIMO));
        Page<Interventor> r = usuarios.findAll(spec, PageRequest.of(Math.max(0, pagina), tam,
                Sort.by(Sort.Order.asc("apellidos").ignoreCase(), Sort.Order.asc("nombre").ignoreCase(), Sort.Order.asc("id"))));
        return new PaginaUsuarios(r.getContent().stream().map(ServicioUsuarios::aSalida).toList(), r.getTotalElements());
    }

    @Transactional(readOnly = true)
    public Usuario obtener(Long id) {
        return aSalida(buscar(id));
    }

    @Transactional
    public UsuarioCreado crear(UsuarioNuevo e) {
        if (e.perfil() == Perfil.COORDINACION) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "No se pueden crear usuarios de coordinación desde la API.");
        }
        if (usuarios.existsByUsuario(e.usuario())) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe un usuario con el nombre " + e.usuario() + ".");
        }
        String password = generarPassword();
        Interventor u = new Interventor(e.usuario(), e.nombre().trim(), "", encoder.encode(password), e.perfil());
        u.setDatosPersonales(e.nombre().trim(), limpiar(e.apellidos()), vacioANulo(e.dni()),
                limpiar(e.telefono()), vacioANulo(e.email()), vacioANulo(e.notas()));
        u.setDebeCambiarPassword(true);
        try {
            u = usuarios.saveAndFlush(u);
        } catch (DataIntegrityViolationException ex) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ya existe un usuario con el nombre " + e.usuario() + ".");
        }
        return new UsuarioCreado(aSalida(u), canal.entregar(u, password));
    }

    @Transactional
    public Usuario modificar(Long id, UsuarioModificado e) {
        Interventor u = modificable(id);
        u.setDatosPersonales(e.nombre().trim(), limpiar(e.apellidos()), vacioANulo(e.dni()),
                limpiar(e.telefono()), vacioANulo(e.email()), vacioANulo(e.notas()));
        u.setActivo(e.activo());
        return aSalida(usuarios.save(u));
    }

    /** Un interventor tiene como mucho una mesa: la lista admite 0 o 1 códigos. */
    @Transactional
    public Usuario asignarMesas(Long id, List<String> codigos) {
        Set<String> distintos = new LinkedHashSet<>(codigos);
        if (distintos.size() > 1) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "Un interventor solo puede tener una mesa asignada.");
        }
        return asignarMesa(id, distintos.isEmpty() ? null : distintos.iterator().next());
    }

    /** Sustituye la mesa del interventor por otra; {@code null} la quita. */
    @Transactional
    public Usuario asignarMesa(Long id, String codigo) {
        List<String> codigos = codigo == null || codigo.isBlank() ? List.of() : List.of(codigo.trim());
        Interventor u = modificable(id);
        if (u.getPerfil() != Perfil.INTERVENTOR) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "Solo se asignan mesas a interventores.");
        }
        Set<String> pedidos = new LinkedHashSet<>(codigos);
        Map<String, Mesa> encontradas = mesas.findByCodigoIn(pedidos).stream()
                .collect(Collectors.toMap(Mesa::getCodigo, m -> m));
        List<String> faltan = pedidos.stream().filter(c -> !encontradas.containsKey(c)).toList();
        if (!faltan.isEmpty()) {
            throw new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe la mesa " + String.join(", ", faltan) + ".");
        }
        u.getMesas().clear();
        u.getMesas().addAll(encontradas.values());
        return aSalida(usuarios.save(u));
    }

    @Transactional
    public Usuario asignarConcejos(Long id, List<String> ines) {
        Interventor u = modificable(id);
        if (u.getPerfil() != Perfil.APODERADO) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "Solo se asignan concejos a apoderados.");
        }
        Set<String> pedidos = new LinkedHashSet<>(ines);
        List<Concejo> encontrados = concejos.findByIneIn(pedidos);
        Set<String> conocidos = encontrados.stream().map(Concejo::getIne).collect(Collectors.toSet());
        List<String> faltan = pedidos.stream().filter(c -> !conocidos.contains(c)).toList();
        if (!faltan.isEmpty()) {
            throw new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe el concejo " + String.join(", ", faltan) + ".");
        }
        u.getConcejos().clear();
        u.getConcejos().addAll(encontrados);
        return aSalida(usuarios.save(u));
    }

    /** Genera una clave temporal nueva, guarda solo su hash y obliga a cambiarla en el próximo acceso. */
    @Transactional
    public PasswordTemporal reenviarPassword(Long id) {
        Interventor u = modificable(id);
        String password = generarPassword();
        u.setPasswordHash(encoder.encode(password));
        u.setDebeCambiarPassword(true);
        usuarios.save(u);
        return new PasswordTemporal(canal.entregar(u, password));
    }

    @Transactional(readOnly = true)
    public List<ConcejoResumen> concejos() {
        Map<String, Object[]> resumen = new HashMap<>();
        for (Object[] f : mesas.resumenPorConcejo()) resumen.put((String) f[0], f);
        return concejos.findAll().stream()
                .sorted(Comparator.comparing(Concejo::getNombre))
                .map(c -> {
                    Object[] f = resumen.get(c.getNombre());
                    return new ConcejoResumen(c.getIne(), c.getNombre(), f == null ? null : (String) f[1],
                            f == null ? 0 : (Long) f[2]);
                }).toList();
    }

    /** Mesas (de un concejo, por ine o nombre, o todas) con los interventores activos que las tienen. */
    @Transactional(readOnly = true)
    public List<MesaConAsignacion> mesasConAsignacion(String concejo) {
        List<Mesa> lista;
        List<Object[]> asignaciones;
        if (concejo == null || concejo.isBlank()) {
            lista = mesas.findAll();
            asignaciones = usuarios.activosPorMesa();
        } else {
            String nombre = concejos.findByIne(concejo.trim()).map(Concejo::getNombre).orElse(concejo.trim());
            lista = mesas.deConcejos(List.of(nombre));
            asignaciones = usuarios.activosPorMesaDeConcejo(nombre);
        }
        Map<Long, List<UsuarioRef>> porMesa = new HashMap<>();
        for (Object[] f : asignaciones) {
            Interventor i = (Interventor) f[1];
            porMesa.computeIfAbsent((Long) f[0], k -> new ArrayList<>())
                    .add(new UsuarioRef(i.getId(), i.getUsuario(), i.getNombre(), i.getApellidos()));
        }
        return lista.stream().sorted(Comparator.comparing(Mesa::getCodigo))
                .map(m -> new MesaConAsignacion(m.getCodigo(), m.getConcejo(), m.getColegio(), m.getLocalidad(),
                        porMesa.getOrDefault(m.getId(), List.of())))
                .toList();
    }

    private Interventor buscar(Long id) {
        return usuarios.findById(id)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe el usuario " + id + "."));
    }

    /** Usuario existente que coordinación puede modificar: los de coordinación no se tocan desde la API. */
    private Interventor modificable(Long id) {
        Interventor u = buscar(id);
        if (u.getPerfil() == Perfil.COORDINACION) {
            throw new ErrorDeDatos(HttpStatus.FORBIDDEN, "Los usuarios de coordinación no se pueden modificar desde aquí.");
        }
        return u;
    }

    private static Usuario aSalida(Interventor u) {
        return new Usuario(u.getId(), u.getUsuario(), u.getPerfil(), u.getNombre(), u.getApellidos(), u.getDni(),
                u.getTelefono(), u.getEmail(), u.getNotas(), u.isActivo(), u.isDebeCambiarPassword(),
                u.getMesas().stream().sorted(Comparator.comparing(Mesa::getCodigo))
                        .map(m -> new MesaRef(m.getCodigo(), m.getConcejo(), m.getColegio(), m.getLocalidad())).toList(),
                u.getMesas().stream().sorted(Comparator.comparing(Mesa::getCodigo)).findFirst()
                        .map(m -> new MesaRef(m.getCodigo(), m.getConcejo(), m.getColegio(), m.getLocalidad())).orElse(null),
                u.getConcejos().stream().sorted(Comparator.comparing(Concejo::getNombre))
                        .map(c -> new ConcejoRef(c.getIne(), c.getNombre())).toList());
    }

    private static String vacioANulo(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static String limpiar(String s) {
        return s == null ? "" : s.trim();
    }
}
