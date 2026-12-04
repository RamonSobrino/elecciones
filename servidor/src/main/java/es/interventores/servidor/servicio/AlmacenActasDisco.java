package es.interventores.servidor.servicio;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/** Almacén en disco bajo {@code interventores.actas.directorio} (variable ACTAS_DIR). */
@Component
public class AlmacenActasDisco implements AlmacenActas {
    private final Path raiz;

    public AlmacenActasDisco(@Value("${interventores.actas.directorio:./datos/actas}") String directorio) {
        this.raiz = Path.of(directorio).toAbsolutePath().normalize();
    }

    /** Resuelve la ruta relativa dentro de la raíz; rechaza cualquier intento de salir de ella. */
    private Path resolver(String rutaRelativa) {
        Path p = raiz.resolve(rutaRelativa).normalize();
        if (!p.startsWith(raiz)) throw new IllegalArgumentException("Ruta fuera del almacén: " + rutaRelativa);
        return p;
    }

    @Override
    public String guardar(String rutaRelativa, byte[] bytes) throws IOException {
        Path destino = resolver(rutaRelativa);
        Files.createDirectories(destino.getParent());
        // Fichero temporal en la misma carpeta y renombrado: nunca queda un fichero a medias con el nombre final.
        Path temporal = Files.createTempFile(destino.getParent(), ".subida-", ".tmp");
        try {
            Files.write(temporal, bytes);
            try {
                Files.move(temporal, destino, StandardCopyOption.ATOMIC_MOVE);
            } catch (AtomicMoveNotSupportedException e) {
                Files.move(temporal, destino, StandardCopyOption.REPLACE_EXISTING);
            }
        } finally {
            Files.deleteIfExists(temporal);
        }
        return rutaRelativa;
    }

    @Override
    public InputStream leer(String rutaRelativa) throws IOException {
        return Files.newInputStream(resolver(rutaRelativa));
    }
}
