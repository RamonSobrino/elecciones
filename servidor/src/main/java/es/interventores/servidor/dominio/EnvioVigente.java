package es.interventores.servidor.dominio;

import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Dato vigente de una mesa y tipo (la versión más alta) sin cargar entidades: solo lo que necesitan el panel y los
 * resultados; {@code porCoordinacion} indica que lo envió coordinación. Los votos por candidatura se rellenan con una segunda consulta de conjunto.
 */
public record EnvioVigente(long id, long mesaId, TipoEnvio tipo, int version, int votantes, Integer votosBlancos,
                           Integer votosNulos, OffsetDateTime recibidoEn, boolean porCoordinacion,
                           Map<String, Integer> votos) {
    public EnvioVigente(long id, long mesaId, TipoEnvio tipo, int version, int votantes, Integer votosBlancos,
                        Integer votosNulos, OffsetDateTime recibidoEn, boolean porCoordinacion) {
        this(id, mesaId, tipo, version, votantes, votosBlancos, votosNulos, recibidoEn, porCoordinacion,
                new LinkedHashMap<>());
    }
}
