package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Fotos de las actas de escrutinio. Van por HTTP directo (no por Kafka) a un almacén de ficheros y sus metadatos a
 * la base. Son independientes del envío de datos. Permisos como los de un envío; hasta 6 fotos por mesa, tipo y
 * usuario; nunca se borran.
 */
@Service
public class ServicioActas {
    private static final Logger log = LoggerFactory.getLogger(ServicioActas.class);

    /** Máximo de fotos de un usuario para una mesa y tipo (un acta puede tener varias hojas). */
    public static final int MAX_FOTOS = 6;

    private final ActaFotoRepository fotos;
    private final MesaRepository mesas;
    private final InterventorRepository interventores;
    private final ConcejoRepository concejos;
    private final ServicioEnvios envios;
    private final AlmacenActas almacen;
    private final long maxBytes;

    public ServicioActas(ActaFotoRepository fotos, MesaRepository mesas, InterventorRepository interventores,
                         ConcejoRepository concejos, ServicioEnvios envios, AlmacenActas almacen,
                         @Value("${interventores.actas.max-bytes:8388608}") long maxBytes) {
        this.fotos = fotos;
        this.mesas = mesas;
        this.interventores = interventores;
        this.concejos = concejos;
        this.envios = envios;
        this.almacen = almacen;
        this.maxBytes = maxBytes;
    }

    public record Resultado(ActaFoto foto, String mesa, boolean duplicada) {}

    public record Imagen(InputStream datos, String contentType, int bytes) {}

    /** Valida y guarda una foto. Un reintento con el mismo {@code uuidCliente} devuelve la ya guardada. */
    public Resultado subir(UUID uuidCliente, String codigoMesa, String tipoTexto, OffsetDateTime creadaEnMovil,
                           byte[] contenido, Interventor yo) {
        TipoEnvio tipo = tipo(tipoTexto);
        Mesa mesa = mesas.findByCodigo(codigoMesa)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "La mesa " + codigoMesa + " no existe."));
        envios.comprobarPermiso(yo, mesa);

        var previa = fotos.findByUuidCliente(uuidCliente);
        if (previa.isPresent()) return duplicada(previa.get(), mesa, tipo, yo);

        if (fotos.contar(mesa.getId(), tipo, yo.getId()) >= MAX_FOTOS) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "Ya hay " + MAX_FOTOS + " fotos de esta acta (mesa " + codigoMesa + ", " + tipo.name() + ").");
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
                dim == null ? null : dim[1], creadaEnMovil, OffsetDateTime.now());
        try {
            return new Resultado(fotos.saveAndFlush(nueva), codigoMesa, false);
        } catch (DataIntegrityViolationException e) {
            // Dos reintentos simultáneos con el mismo uuid: gana el primero; el fichero es el mismo (misma ruta).
            return duplicada(fotos.findByUuidCliente(uuidCliente).orElseThrow(() -> e), mesa, tipo, yo);
        }
    }

    private Resultado duplicada(ActaFoto previa, Mesa mesa, TipoEnvio tipo, Interventor yo) {
        if (!previa.getMesa().getId().equals(mesa.getId()) || previa.getTipo() != tipo
                || !previa.getInterventor().getId().equals(yo.getId())) {
            throw new ErrorDeDatos(HttpStatus.CONFLICT, "Ese identificador de foto ya se usó para otra foto.");
        }
        return new Resultado(previa, mesa.getCodigo(), true);
    }

    private static TipoEnvio tipo(String texto) {
        TipoEnvio t = null;
        try {
            if (texto != null) t = TipoEnvio.valueOf(texto.trim());
        } catch (IllegalArgumentException ignorada) {
            // se informa abajo
        }
        if (t == null || !t.esEscrutinio()) {
            throw new ErrorDeDatos(HttpStatus.UNPROCESSABLE_CONTENT,
                    "El tipo de acta debe ser ESCRUTINIO o ESCRUTINIO_MUNICIPAL.");
        }
        return t;
    }

    /** {@code <ine o concejo>/<codigo-mesa>/<tipo>/<uuid>.<ext>}; nunca se usa nada que venga del cliente salvo el uuid. */
    private String rutaDe(Mesa mesa, TipoEnvio tipo, UUID uuid, Formato formato) {
        String concejo = concejos.findByNombre(mesa.getConcejo()).map(Concejo::getIne).orElse(mesa.getConcejo());
        return limpio(concejo) + "/" + limpio(mesa.getCodigo()) + "/" + tipo.name() + "/" + uuid + "." + formato.extension;
    }

    private static String limpio(String s) {
        return s.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    /** Fotos de una mesa (o de todas si no se indica) con su autor, por tipo y recepción. */
    @Transactional(readOnly = true)
    public List<ActaFoto> listar(String codigoMesa) {
        return codigoMesa == null || codigoMesa.isBlank() ? fotos.todas() : fotos.deMesa(codigoMesa);
    }

    /** Abre la imagen guardada; 404 si la foto no existe o falta el fichero. */
    public Imagen imagen(Long id) {
        ActaFoto f = fotos.findById(id)
                .orElseThrow(() -> new ErrorDeDatos(HttpStatus.NOT_FOUND, "No existe esa foto."));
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
