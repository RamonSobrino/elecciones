package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Documentos de la mesa: fotos de las actas de escrutinio, del acta de constitución, de incidencias y otros
 * documentos. Van por HTTP directo (no por Kafka) a un almacén de ficheros y sus metadatos a la base. Son
 * independientes del envío de datos. Permisos como los de un envío; límites por mesa, tipo y usuario
 * ({@link TipoDocumento#maxFotos()}); nunca se borran.
 */
@Service
public class ServicioActas {
    private static final Logger log = LoggerFactory.getLogger(ServicioActas.class);

    /** Máximo de fotos de un usuario para una mesa y tipo de acta (un acta puede tener varias hojas). */
    public static final int MAX_FOTOS = 6;
    public static final int MAX_DESCRIPCION = 200;

    private final ActaFotoRepository fotos;
    private final MesaRepository mesas;
    private final InterventorRepository interventores;
    private final ConcejoRepository concejos;
    private final ServicioEnvios envios;
    private final IncidenciaRepository incidencias;
    private final AlmacenActas almacen;
    private final long maxBytes;

    public ServicioActas(ActaFotoRepository fotos, MesaRepository mesas, InterventorRepository interventores,
                         ConcejoRepository concejos, ServicioEnvios envios, IncidenciaRepository incidencias,
                         AlmacenActas almacen,
                         @Value("${interventores.actas.max-bytes:8388608}") long maxBytes) {
        this.fotos = fotos;
        this.mesas = mesas;
        this.interventores = interventores;
        this.concejos = concejos;
        this.envios = envios;
        this.incidencias = incidencias;
        this.almacen = almacen;
        this.maxBytes = maxBytes;
    }

    public record Resultado(ActaFoto foto, String mesa, boolean duplicada, UUID incidencia) {}

    public record Imagen(InputStream datos, String contentType, int bytes) {}

    /** Valida y guarda una foto. Un reintento con el mismo {@code uuidCliente} devuelve la ya guardada. */
    public Resultado subir(UUID uuidCliente, String codigoMesa, String tipoTexto, UUID uuidIncidencia,
                           String descripcion, OffsetDateTime creadaEnMovil, byte[] contenido, Interventor yo) {
        TipoDocumento tipo = tipo(tipoTexto);
        Mesa mesa = mesas.findByCodigo(codigoMesa)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + codigoMesa + " no existe."));
        envios.comprobarPermiso(yo, mesa);

        var previa = fotos.findByUuidCliente(uuidCliente);
        if (previa.isPresent()) return duplicada(previa.get(), mesa, tipo, yo);

        String texto = descripcion == null || descripcion.isBlank() ? null : descripcion.trim();
        if (texto != null && texto.length() > MAX_DESCRIPCION) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "La descripción no puede pasar de " + MAX_DESCRIPCION + " caracteres.");
        }
        Long incidenciaId = null;
        if (tipo == TipoDocumento.INCIDENCIA) {
            if (uuidIncidencia == null) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "Con tipo INCIDENCIA hay que indicar la incidencia.");
            }
            Incidencia inc = incidencias.findByUuidCliente(uuidIncidencia)
                    .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "La incidencia no existe."));
            if (!inc.getMesa().getId().equals(mesa.getId()) || !inc.getInterventor().getId().equals(yo.getId())) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                        "La incidencia debe ser del mismo usuario y de la misma mesa.");
            }
            incidenciaId = inc.getId();
            if (fotos.contarDeIncidencia(incidenciaId) >= tipo.maxFotos()) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                        "Ya hay " + tipo.maxFotos() + " fotos de esta incidencia.");
            }
        } else if (fotos.contar(mesa.getId(), tipo, yo.getId()) >= tipo.maxFotos()) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Ya hay " + tipo.maxFotos() + " fotos de este documento (mesa " + codigoMesa + ", " + tipo.name() + ").");
        }
        if (contenido.length == 0) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "La foto está vacía.");
        }
        if (contenido.length > maxBytes) {
            throw new ErrorDeDatos(HttpStatus.PAYLOAD_TOO_LARGE,
                    "La foto es demasiado grande (máximo " + maxBytes / (1024 * 1024) + " MB).");
        }
        Formato formato = Formato.detectar(contenido);
        if (formato == null) {
            throw new ErrorDeDatos(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Formato de imagen no admitido (solo JPEG, PNG o WEBP).");
        }

        String ruta = rutaDe(mesa, tipo, uuidCliente, formato);
        try {
            almacen.guardar(ruta, contenido);
        } catch (IOException e) {
            log.error("No se pudo guardar la foto {}: {}", ruta, e.toString());
            throw new ErrorDeDatos(HttpStatus.SERVICE_UNAVAILABLE, "No se pudo guardar la foto, inténtalo de nuevo.");
        }
        int[] dim = dimensiones(contenido, formato);
        ActaFoto nueva = new ActaFoto(uuidCliente, mesa, tipo, interventores.getReferenceById(yo.getId()), ruta,
                formato.contentType, contenido.length, sha256(contenido), dim == null ? null : dim[0],
                dim == null ? null : dim[1], creadaEnMovil, OffsetDateTime.now(), incidenciaId, texto);
        try {
            return new Resultado(fotos.saveAndFlush(nueva), codigoMesa, false, uuidIncidencia);
        } catch (DataIntegrityViolationException e) {
            // Dos reintentos simultáneos con el mismo uuid: gana el primero; el fichero es el mismo (misma ruta).
            return duplicada(fotos.findByUuidCliente(uuidCliente).orElseThrow(() -> e), mesa, tipo, yo);
        }
    }

    private Resultado duplicada(ActaFoto previa, Mesa mesa, TipoDocumento tipo, Interventor yo) {
        if (!previa.getMesa().getId().equals(mesa.getId()) || previa.getTipo() != tipo
                || !previa.getInterventor().getId().equals(yo.getId())) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de foto ya se usó para otra foto.");
        }
        UUID inc = previa.getIncidenciaId() == null ? null
                : incidencias.findById(previa.getIncidenciaId()).map(Incidencia::getUuidCliente).orElse(null);
        return new Resultado(previa, mesa.getCodigo(), true, inc);
    }

    private static TipoDocumento tipo(String texto) {
        TipoDocumento t = null;
        try {
            if (texto != null) t = TipoDocumento.valueOf(texto.trim());
        } catch (IllegalArgumentException ignorada) {
            // se informa abajo
        }
        if (t == null) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "El tipo de documento debe ser ESCRUTINIO, ESCRUTINIO_MUNICIPAL, CONSTITUCION, INCIDENCIA u OTRO.");
        }
        return t;
    }

    /** {@code <ine o concejo>/<codigo-mesa>/<tipo>/<uuid>.<ext>}; nunca se usa nada que venga del cliente salvo el uuid. */
    private String rutaDe(Mesa mesa, TipoDocumento tipo, UUID uuid, Formato formato) {
        String concejo = concejos.findByNombre(mesa.getConcejo()).map(Concejo::getIne).orElse(mesa.getConcejo());
        return limpio(concejo) + "/" + limpio(mesa.getCodigo()) + "/" + tipo.name() + "/" + uuid + "." + formato.extension;
    }

    private static String limpio(String s) {
        return s.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    /** Fotos de una mesa (o de todas si no se indica) con su autor, por tipo y recepción, dentro del ámbito. */
    @Transactional(readOnly = true)
    public List<ActaFoto> listar(String codigoMesa, AmbitoCoordinacion ambito) {
        if (codigoMesa != null && !codigoMesa.isBlank()) {
            List<ActaFoto> deMesa = fotos.deMesa(codigoMesa);
            if (!deMesa.isEmpty()) ambito.exigirMesa(deMesa.get(0).getMesa());
            return deMesa;
        }
        List<ActaFoto> todas = fotos.todas();
        if (ambito.todas()) return todas;
        return todas.stream().filter(f -> ambito.permiteMesa(f.getMesa())).toList();
    }

    /** Filtros de {@link #documentos}: todos opcionales. {@code zona} es el id de la zona; {@code concejo} el ine. */
    public record FiltroDocumentos(Long zona, String concejo, String mesa, String tipo, String usuario) {}

    public record Documento(ActaFoto foto, String zona, Long zonaId, UUID incidencia) {}

    public record PaginaDocumentos(long total, List<Documento> elementos) {}

    public static final int TAMANO_MAXIMO = 100;

    /** Documentos de la mesa de todo el ámbito, los más recientes primero, paginados (pagina desde 0). */
    @Transactional(readOnly = true)
    public PaginaDocumentos documentos(FiltroDocumentos f, AmbitoCoordinacion ambito, int pagina, int tamano) {
        TipoDocumento tipo = null;
        if (f.tipo() != null && !f.tipo().isBlank()) {
            try {
                tipo = TipoDocumento.valueOf(f.tipo().trim());
            } catch (IllegalArgumentException e) {
                throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT, "El tipo de documento no es válido.");
            }
        }
        // Concejos (por nombre) permitidos por el ámbito y por los filtros de zona y concejo.
        List<Concejo> todos = concejos.todosConZona();
        List<String> permitidos = null; // null = sin límite
        if (!ambito.todas()) permitidos = todos.stream().filter(c -> ambito.permiteConcejoId(c.getId())).map(Concejo::getNombre).toList();
        if (f.zona() != null) {
            if (!ambito.permiteZona(f.zona())) throw AmbitoCoordinacion.fuera();
            List<String> deZona = todos.stream().filter(c -> c.getZona() != null && c.getZona().getId().equals(f.zona()))
                    .map(Concejo::getNombre).toList();
            permitidos = permitidos == null ? deZona : interseccion(permitidos, deZona);
        }
        if (f.concejo() != null && !f.concejo().isBlank()) {
            Concejo c = todos.stream().filter(x -> x.getIne().equals(f.concejo().trim())).findFirst().orElse(null);
            if (c != null) ambito.exigirConcejo(c.getNombre());
            List<String> uno = c == null ? List.of() : List.of(c.getNombre());
            permitidos = permitidos == null ? uno : interseccion(permitidos, uno);
        }
        final List<String> limite = permitidos;
        final TipoDocumento filtroTipo = tipo;
        Specification<ActaFoto> spec = (raiz, consulta, cb) -> {
            if (consulta.getResultType() != Long.class && consulta.getResultType() != long.class) {
                raiz.fetch("mesa");
                raiz.fetch("interventor");
            }
            var mesa = raiz.join("mesa");
            List<jakarta.persistence.criteria.Predicate> p = new ArrayList<>();
            if (limite != null) p.add(limite.isEmpty() ? cb.disjunction() : mesa.get("concejo").in(limite));
            if (f.mesa() != null && !f.mesa().isBlank()) p.add(cb.equal(mesa.get("codigo"), f.mesa().trim()));
            if (filtroTipo != null) p.add(cb.equal(raiz.get("tipo"), filtroTipo));
            if (f.usuario() != null && !f.usuario().isBlank()) {
                p.add(cb.equal(raiz.join("interventor").get("usuario"), f.usuario().trim()));
            }
            return cb.and(p.toArray(new jakarta.persistence.criteria.Predicate[0]));
        };
        int tam = Math.max(1, Math.min(tamano, TAMANO_MAXIMO));
        Page<ActaFoto> r = fotos.findAll(spec, PageRequest.of(Math.max(0, pagina), tam,
                org.springframework.data.domain.Sort.by(org.springframework.data.domain.Sort.Order.desc("recibidaEn"),
                        org.springframework.data.domain.Sort.Order.desc("id"))));
        java.util.Map<String, Concejo> porNombre = new java.util.HashMap<>();
        todos.forEach(c -> porNombre.put(c.getNombre(), c));
        // Uuid de la incidencia de las fotos de incidencias de esta página (una consulta).
        List<Long> idsInc = r.getContent().stream().map(ActaFoto::getIncidenciaId).filter(java.util.Objects::nonNull).distinct().toList();
        java.util.Map<Long, UUID> uuids = new java.util.HashMap<>();
        if (!idsInc.isEmpty()) incidencias.findAllById(idsInc).forEach(i -> uuids.put(i.getId(), i.getUuidCliente()));
        List<Documento> elementos = r.getContent().stream().map(a -> {
            Concejo c = porNombre.get(a.getMesa().getConcejo());
            return new Documento(a, c == null || c.getZona() == null ? null : c.getZona().getNombre(),
                    c == null || c.getZona() == null ? null : c.getZona().getId(),
                    a.getIncidenciaId() == null ? null : uuids.get(a.getIncidenciaId()));
        }).toList();
        return new PaginaDocumentos(r.getTotalElements(), elementos);
    }

    private static List<String> interseccion(List<String> a, List<String> b) {
        return a.stream().filter(b::contains).toList();
    }

    /** Abre la imagen guardada; 404 si la foto no existe o falta el fichero; 403 si es de otra zona. */
    @Transactional(readOnly = true)
    public Imagen imagen(Long id, AmbitoCoordinacion ambito) {
        ActaFoto f = fotos.findById(id)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe esa foto."));
        ambito.exigirMesa(f.getMesa());
        try {
            return new Imagen(almacen.leer(f.getRuta()), f.getContentType(), f.getBytes());
        } catch (IOException e) {
            throw new ErrorDeDatos(HttpStatus.NOT_FOUND, "No se encuentra el fichero de esa foto.");
        }
    }

    /** Formatos admitidos, reconocidos por sus bytes iniciales (no por el nombre ni el Content-Type del cliente). */
    private enum Formato {
        JPEG("image/jpeg", "jpg"), PNG("image/png", "png"), WEBP("image/webp", "webp");

        final String contentType;
        final String extension;

        Formato(String contentType, String extension) {
            this.contentType = contentType;
            this.extension = extension;
        }

        static Formato detectar(byte[] b) {
            if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) return JPEG;
            if (b.length >= 4 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') return PNG;
            if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                    && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') return WEBP;
            return null;
        }
    }

    /** Ancho y alto leyendo solo la cabecera (JPEG y PNG); null si no se puede (WEBP o fichero dañado). */
    private static int[] dimensiones(byte[] contenido, Formato formato) {
        if (formato == Formato.WEBP) return null;
        try (ImageInputStream in = ImageIO.createImageInputStream(new java.io.ByteArrayInputStream(contenido))) {
            Iterator<ImageReader> lectores = ImageIO.getImageReaders(in);
            if (!lectores.hasNext()) return null;
            ImageReader lector = lectores.next();
            try {
                lector.setInput(in, true, true);
                return new int[]{lector.getWidth(0), lector.getHeight(0)};
            } finally {
                lector.dispose();
            }
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    private static String sha256(byte[] contenido) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(contenido));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
