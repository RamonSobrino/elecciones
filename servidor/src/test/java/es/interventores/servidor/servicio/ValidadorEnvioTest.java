package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;

import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.TipoEnvio;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class ValidadorEnvioTest {
    private final ValidadorEnvio validador = new ValidadorEnvio();
    private final Set<String> siglas = Set.of("PARTIDO-A", "PARTIDO-B", "PARTIDO-C");

    private EnvioEntrada escrutinio(int votantes, int blancos, int nulos, Map<String, Integer> votos) {
        return new EnvioEntrada(UUID.randomUUID(), "m", TipoEnvio.ESCRUTINIO, votantes, blancos, nulos, votos, "",
                OffsetDateTime.now());
    }

    @Test
    void escrutinioCorrectoNoDaErrores() {
        var e = escrutinio(100, 5, 5, Map.of("PARTIDO-A", 50, "PARTIDO-B", 30, "PARTIDO-C", 10));
        assertTrue(validador.validar(e, 500, siglas).isEmpty());
    }

    @Test
    void sumasQueNoCuadran() {
        var e = escrutinio(100, 5, 5, Map.of("PARTIDO-A", 50, "PARTIDO-B", 30, "PARTIDO-C", 9));
        List<String> errores = validador.validar(e, 500, siglas);
        assertEquals(1, errores.size());
        assertTrue(errores.get(0).contains("Las sumas no cuadran"));
    }

    @Test
    void votantesSuperanElCenso() {
        var e = escrutinio(100, 5, 5, Map.of("PARTIDO-A", 50, "PARTIDO-B", 30, "PARTIDO-C", 10));
        List<String> errores = validador.validar(e, 99, siglas);
        assertTrue(errores.stream().anyMatch(m -> m.contains("superan el censo")));
    }

    @Test
    void faltaUnaCandidatura() {
        var e = escrutinio(90, 5, 5, Map.of("PARTIDO-A", 50, "PARTIDO-B", 30));
        List<String> errores = validador.validar(e, 500, siglas);
        assertTrue(errores.stream().anyMatch(m -> m.contains("Faltan votos de: PARTIDO-C")));
    }

    @Test
    void candidaturaDesconocida() {
        var e = escrutinio(100, 5, 5, Map.of("PARTIDO-A", 50, "PARTIDO-B", 30, "PARTIDO-C", 5, "OTRA", 5));
        assertTrue(validador.validar(e, 500, siglas).stream().anyMatch(m -> m.contains("desconocidas: OTRA")));
    }

    @Test
    void participacionConVotosEsError() {
        var e = new EnvioEntrada(UUID.randomUUID(), "m", TipoEnvio.PARTICIPACION_14, 50, 1, null, null, "",
                OffsetDateTime.now());
        assertTrue(validador.validar(e, 500, siglas).stream().anyMatch(m -> m.contains("solo lleva el número de votantes")));
    }

    @Test
    void participacionCorrecta() {
        var e = new EnvioEntrada(UUID.randomUUID(), "m", TipoEnvio.PARTICIPACION_18, 50, null, null, null, "",
                OffsetDateTime.now());
        assertTrue(validador.validar(e, 500, siglas).isEmpty());
    }

    @Test
    void lasCuatroHorasDeParticipacionTienenLasMismasReglas() {
        for (TipoEnvio t : TipoEnvio.PARTICIPACIONES) {
            var ok = new EnvioEntrada(UUID.randomUUID(), "m", t, 50, null, null, null, "", OffsetDateTime.now());
            assertTrue(validador.validar(ok, 500, siglas).isEmpty(), t.name());
            var conVotos = new EnvioEntrada(UUID.randomUUID(), "m", t, 50, 1, null, null, "", OffsetDateTime.now());
            assertTrue(validador.validar(conVotos, 500, siglas).stream()
                    .anyMatch(m -> m.contains("solo lleva el número de votantes")), t.name());
            var excede = new EnvioEntrada(UUID.randomUUID(), "m", t, 501, null, null, null, "", OffsetDateTime.now());
            assertTrue(validador.validar(excede, 500, siglas).stream()
                    .anyMatch(m -> m.contains("superan el censo")), t.name());
        }
    }
}
