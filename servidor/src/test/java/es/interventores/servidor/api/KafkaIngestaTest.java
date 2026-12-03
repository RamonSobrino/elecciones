package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.dominio.EnvioRepository;
import es.interventores.servidor.dominio.InterventorRepository;
import es.interventores.servidor.kafka.Temas;
import java.time.Duration;
import java.util.*;
import org.apache.kafka.clients.consumer.*;
import org.apache.kafka.common.TopicPartition;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.kafka.core.KafkaTemplate;

/** Flujo completo con Kafka embebido: API de ingesta, consumidor, estados y cola de rechazados. */
class KafkaIngestaTest extends BaseApiTest {
    static final String MESA1 = "33-044-01-001-A";
    static final String MESA2 = "33-024-02-003-B";

    @Value("${spring.kafka.bootstrap-servers}") String bootstrap;
    @Autowired KafkaTemplate<String, String> kafka;
    @Autowired EnvioRepository envios;
    @Autowired InterventorRepository interventores;

    private Consumer<String, String> consumidor() {
        Map<String, Object> p = new HashMap<>();
        p.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, bootstrap);
        p.put(ConsumerConfig.GROUP_ID_CONFIG, "prueba-" + UUID.randomUUID());
        p.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
        return new KafkaConsumer<>(p, new StringDeserializer(), new StringDeserializer());
    }

    /** Mensajes que hay ahora en envios.entrada (suma de los offsets finales). */
    private long mensajesEnEntrada() {
        try (Consumer<String, String> c = consumidor()) {
            List<TopicPartition> ps = c.partitionsFor(Temas.ENTRADA).stream()
                    .map(i -> new TopicPartition(i.topic(), i.partition())).toList();
            return c.endOffsets(ps).values().stream().mapToLong(Long::longValue).sum();
        }
    }

    /** Lee un topic desde el principio hasta encontrar un mensaje cuyo valor contiene el texto. */
    private Optional<ConsumerRecord<String, String>> buscarEn(String tema, String texto) {
        try (Consumer<String, String> c = consumidor()) {
            c.subscribe(List.of(tema));
            long limite = System.currentTimeMillis() + 30_000;
            while (System.currentTimeMillis() < limite) {
                for (ConsumerRecord<String, String> r : c.poll(Duration.ofMillis(300))) {
                    if (r.value().contains(texto)) return Optional.of(r);
                }
            }
            return Optional.empty();
        }
    }

    private String enviarYAceptar(String token, String cuerpo) throws Exception {
        return mvc.perform(post("/envios").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                        .content(cuerpo))
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
    }

    @Test
    void envioValidoTerminaGuardadoYApareceEnResultados() throws Exception {
        String luis = login("luis", "clave-luis");
        UUID uuid = UUID.randomUUID();
        enviarYAceptar(luis, ApiIntegracionTest.participacion(uuid, MESA2, "PARTICIPACION_14", 321));
        String estado = esperarEstado(luis, uuid, "GUARDADO");
        assertNull(JsonPath.<String>read(estado, "$.motivo"));
        assertNotNull(JsonPath.<String>read(estado, "$.actualizadoEn"));
        int version = JsonPath.<Integer>read(estado, "$.version");
        // Evento en envios.procesados con clave = mesa
        var evento = buscarEn(Temas.PROCESADOS, uuid.toString()).orElseThrow();
        assertEquals(MESA2, evento.key());
        assertEquals(version, JsonPath.<Integer>read(evento.value(), "$.version"));
        assertEquals("PARTICIPACION_14", JsonPath.<String>read(evento.value(), "$.tipo"));
        // El dato vigente aparece en /resultados (la última versión de participación de la mesa)
        mvc.perform(get("/resultados").header("Authorization", login("coordinacion", "cambiar-esto")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas[?(@.mesa=='" + MESA2 + "')].participacion14").isNotEmpty());
    }

    @Test
    void reintentoConElMismoUuidNoDuplica() throws Exception {
        String luis = login("luis", "clave-luis");
        UUID uuid = UUID.randomUUID();
        String cuerpo = ApiIntegracionTest.participacion(uuid, MESA2, "PARTICIPACION_14", 200);
        enviarYAceptar(luis, cuerpo);
        enviarYAceptar(luis, cuerpo); // el móvil no vio la respuesta y reintenta antes de que se guarde, o después
        esperarEstado(luis, uuid, "GUARDADO");
        mvc.perform(post("/envios").header("Authorization", luis).contentType(MediaType.APPLICATION_JSON).content(cuerpo))
                .andExpect(status().isOk()).andExpect(jsonPath("$.duplicado").value(true));
        assertEquals(1, envios.findAll().stream().filter(e -> e.getUuidCliente().equals(uuid)).count());
    }

    @Test
    void erroresSincronosNoPublicanNada() throws Exception {
        String ana = login("ana", "clave-ana");
        long antes = mensajesEnEntrada();
        UUID u422 = UUID.randomUUID(), u403 = UUID.randomUUID(), u404 = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.escrutinio(u422, MESA1, 250, 150, 50, 10, 5, 400)))
                .andExpect(status().isUnprocessableContent());
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.escrutinio(u403, MESA2, 250, 150, 50, 10, 5, 465)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.escrutinio(u404, "99-999-99-999-Z", 250, 150, 50, 10, 5, 465)))
                .andExpect(status().isNotFound());
        mvc.perform(post("/envios").header("Authorization", ana).contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        assertEquals(antes, mensajesEnEntrada());
        for (UUID u : List.of(u422, u403, u404)) {
            mvc.perform(get("/envios/" + u + "/estado").header("Authorization", ana)).andExpect(status().isNotFound());
        }
    }

    @Test
    void errorPermanenteVaARechazadosSinReintentar() throws Exception {
        String ana = login("ana", "clave-ana");
        Long idAna = interventores.findByUsuario("ana").orElseThrow().getId();
        UUID uuid = UUID.randomUUID();
        // Un mensaje que no pasó por la API: la mesa no existe (404 al guardar).
        String mensaje = """
                {"interventorId":%d,"envio":{"uuidCliente":"%s","mesa":"99-999-99-999-Z","tipo":"PARTICIPACION_14",
                 "votantes":10,"creadoEnMovil":"2026-05-17T14:00:00+02:00"}}
                """.formatted(idAna, uuid);
        kafka.send(Temas.ENTRADA, "99-999-99-999-Z", mensaje).get();
        String estado = esperarEstado(ana, uuid, "RECHAZADO");
        
        assertTrue(JsonPath.<String>read(estado, "$.motivo").contains("99-999-99-999-Z"), estado);
        assertNull(JsonPath.<Integer>read(estado, "$.version"));
        var dlq = buscarEn(Temas.RECHAZADOS, uuid.toString()); assertTrue(dlq.isPresent());
        assertTrue(envios.findAll().stream().noneMatch(e -> e.getUuidCliente().equals(uuid)));
    }

    @Test
    void jsonIlegibleVaARechazados() throws Exception {
        String marca = "esto-no-es-json-" + UUID.randomUUID();
        kafka.send(Temas.ENTRADA, "33-044-01-001-A", marca).get();
        var r = buscarEn(Temas.RECHAZADOS, marca);
        assertTrue(r.isPresent());
    }

    @Test
    void variosEnviosDeLaMismaMesaSeNumeranEnOrden() throws Exception {
        String ana = login("ana", "clave-ana");
        // Mesa 1, PARTICIPACION_14: solo esta prueba envía este tipo a esta mesa (si se repitiera, las versiones seguirían a las previas).
        List<UUID> uuids = List.of(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
        for (int i = 0; i < 3; i++) {
            enviarYAceptar(ana, ApiIntegracionTest.participacion(uuids.get(i), MESA1, "PARTICIPACION_14", 100 + i));
        }
        for (int i = 0; i < 3; i++) {
            String estado = esperarEstado(ana, uuids.get(i), "GUARDADO");
            assertEquals(i + 1, JsonPath.<Integer>read(estado, "$.version"));
        }
    }

    @Test
    void estadoDeOtroInterventorEs403() throws Exception {
        String luis = login("luis", "clave-luis");
        UUID uuid = UUID.randomUUID();
        enviarYAceptar(luis, ApiIntegracionTest.participacion(uuid, MESA2, "PARTICIPACION_14", 250));
        esperarEstado(luis, uuid, "GUARDADO");
        mvc.perform(get("/envios/" + uuid + "/estado").header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/envios/" + uuid + "/estado").header("Authorization", login("coordinacion", "cambiar-esto")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("GUARDADO"));
        mvc.perform(get("/envios/" + UUID.randomUUID() + "/estado").header("Authorization", luis))
                .andExpect(status().isNotFound());
        mvc.perform(get("/envios/" + uuid + "/estado")).andExpect(status().isUnauthorized());
    }
}
