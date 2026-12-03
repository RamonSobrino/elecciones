package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.api.Dtos.EnvioEntrada;
import es.interventores.servidor.dominio.InterventorRepository;
import es.interventores.servidor.dominio.TipoEnvio;
import es.interventores.servidor.kafka.PublicadorEnvios;
import es.interventores.servidor.servicio.ServicioEnvios;
import es.interventores.servidor.servicio.ServicioEstados;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

/**
 * Coordinación edita un dato de la mesa de Ana (Oviedo): desde entonces ese dato (mesa y tipo) queda bloqueado para
 * el interventor; los demás tipos siguen abiertos. Esta clase usa PARTICIPACION_12 y PARTICIPACION_16 de esa mesa
 * y el escrutinio municipal de esa mesa.
 */
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class EdicionCoordinacionTest extends BaseApiTest {
    static final String MESA = ApiIntegracionTest.MESA1;
    static final String MENSAJE = ServicioEnvios.MENSAJE_FIJADO_POR_COORDINACION;
    static final String MESAS_PANEL = "$.circunscripciones[*].concejos[*].mesas[?(@.codigo=='%s')]";

    @Autowired InterventorRepository interventores;
    @Autowired ServicioEnvios servicio;
    @Autowired ServicioEstados estados;
    @Autowired PublicadorEnvios publicador;

    private void enviarComo(String token, UUID uuid, String tipo, int votantes) throws Exception {
        mvc.perform(post("/envios").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.participacion(uuid, MESA, tipo, votantes)))
                .andExpect(status().isAccepted());
        esperarEstado(token, uuid, "GUARDADO");
    }

    private EnvioEntrada participacion12(int votantes) {
        return new EnvioEntrada(UUID.randomUUID(), MESA, TipoEnvio.PARTICIPACION_12, votantes, null, null, null,
                null, OffsetDateTime.now());
    }

    private String panel(String coord) throws Exception {
        return mvc.perform(get("/coordinacion/panel").header("Authorization", coord))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test @Order(1)
    void interventorNoPuedeCambiarLoQueFijoCoordinacion() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String ana = login("ana", "clave-ana");
        enviarComo(coord, UUID.randomUUID(), "PARTICIPACION_16", 100);

        UUID bloqueado = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.participacion(bloqueado, MESA, "PARTICIPACION_16", 120)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errores[0]").value(MENSAJE));
        // No se anotó ningún estado de ese envío
        mvc.perform(get("/envios/" + bloqueado + "/estado").header("Authorization", ana)).andExpect(status().isNotFound());

        // Otro tipo de la misma mesa sigue abierto para el interventor
        servicio.comprobar(participacion12(90), interventores.findByUsuario("ana").orElseThrow());

        // Coordinación puede corregir de nuevo: sube la versión
        UUID u2 = UUID.randomUUID();
        enviarComo(coord, u2, "PARTICIPACION_16", 110);
        String estado = esperarEstado(coord, u2, "GUARDADO");
        assertEquals(2, JsonPath.<Integer>read(estado, "$.version"));

        // Un reintento idempotente de lo ya guardado sigue devolviendo OK (200, duplicado)
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.participacion(u2, MESA, "PARTICIPACION_16", 110)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.duplicado").value(true));
    }

    @Test @Order(2)
    void misMesasYPanelExponenLoFijadoPorCoordinacion() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String ana = login("ana", "clave-ana");
        String mis = mvc.perform(get("/mis-mesas").header("Authorization", ana)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(List.of("PARTICIPACION_16"), JsonPath.read(mis, "$.mesas[0].bloqueados"));
        assertEquals(110, JsonPath.<Integer>read(mis, "$.mesas[0].datosCoordinacion.PARTICIPACION_16.votantes"));

        List<String> fijados = JsonPath.read(panel(coord), MESAS_PANEL.formatted(MESA) + ".fijadosPorCoordinacion[*]");
        assertEquals(List.of("PARTICIPACION_16"), fijados);
    }

    @Test @Order(3)
    void escrutinioDeCoordinacionMarcaPorCoordinacionEnElPanel() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        UUID u = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(MunicipalApiTest.municipal(u, MESA, "{\"PARTIDO-A\":200,\"PARTIDO-B\":100,\"LOCAL-X\":50}", 5, 5, 360)))
                .andExpect(status().isAccepted());
        esperarEstado(coord, u, "GUARDADO");
        String mesa = MESAS_PANEL.formatted(MESA);
        String d = panel(coord);
        assertEquals(List.of(true), JsonPath.read(d, mesa + ".escrutinioMunicipal.porCoordinacion"));
        assertEquals(List.of("PARTICIPACION_16", "ESCRUTINIO_MUNICIPAL"), JsonPath.read(d, mesa + ".fijadosPorCoordinacion[*]"));
    }

    /** Carrera: el envío del interventor se validó antes, pero llega a guardarse después del de coordinación. */
    @Test @Order(4)
    void envioDeInterventorQueLlegaTardeSeRechazaConMotivo() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        String ana = login("ana", "clave-ana");
        EnvioEntrada datosAna = participacion12(90);
        var yo = interventores.findByUsuario("ana").orElseThrow();
        servicio.comprobar(datosAna, yo); // la API lo habría aceptado

        enviarComo(coord, UUID.randomUUID(), "PARTICIPACION_12", 95); // coordinación se adelanta

        estados.registrarAceptado(datosAna, yo.getId());
        publicador.publicarEntrada(datosAna, yo.getId());
        String estado = esperarEstado(ana, datosAna.uuidCliente(), "RECHAZADO");
        assertTrue(JsonPath.<String>read(estado, "$.motivo").contains(MENSAJE), estado);
        // El dato sigue siendo el de coordinación
        mvc.perform(get("/mis-mesas").header("Authorization", ana))
                .andExpect(jsonPath("$.mesas[0].datosCoordinacion.PARTICIPACION_12.votantes").value(95));
    }
}
