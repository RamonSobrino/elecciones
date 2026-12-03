package es.interventores.servidor.servicio;

import java.io.IOException;
import java.io.InputStream;

/** Almacén de los ficheros de las fotos de actas. Hoy en disco; preparado para cambiar a S3. */
public interface AlmacenActas {
    /** Guarda los bytes en la ruta relativa indicada (escritura atómica) y devuelve esa ruta. */
    String guardar(String rutaRelativa, byte[] bytes) throws IOException;

    /** Abre el fichero guardado en esa ruta relativa. */
    InputStream leer(String rutaRelativa) throws IOException;
}
