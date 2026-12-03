package es.interventores.servidor.api;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import java.time.Duration;
import java.util.UUID;
import org.awaitility.Awaitility;
import org.junit.jupiter.api.Assertions;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.kafka.test.context.EmbeddedKafka;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Base de las pruebas de API: Kafka embebido y reintentos de milisegundos.
 * Todas las clases que la usan comparten el mismo contexto y el mismo broker.
 */
@SpringBootTest(properties = {
        "interventores.kafka.espera-ms=100",
        "interventores.kafka.multiplicador=2",
        "interventores.kafka.intentos=3",
        // Panel síncrono (sin intervalo): las pruebas leen el panel justo después de guardar.
        "interventores.panel.intervalo-ms=0"})
@AutoConfigureMockMvc
@ActiveProfiles("dev")
@EmbeddedKafka(partitions = 1, bootstrapServersProperty = "spring.kafka.bootstrap-servers")
abstract class BaseApiTest {
    @Autowired protected MockMvc mvc;

    protected String login(String usuario, String clave) throws Exception {
        String cuerpo = mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"%s\",\"password\":\"%s\"}".formatted(usuario, clave)))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.<String>read(cuerpo, "$.token");
    }

    /** Espera (hasta 30 s) a que el envío llegue al estado indicado y devuelve el JSON del estado. */
    protected String esperarEstado(String token, UUID uuid, String esperado) {
        String[] ultimo = new String[1];
        try {
            Awaitility.await().atMost(Duration.ofSeconds(30)).pollInterval(Duration.ofMillis(100)).until(() -> {
                var r = mvc.perform(get("/envios/" + uuid + "/estado").header("Authorization", token)).andReturn().getResponse();
                if (r.getStatus() != 200) return false;
                ultimo[0] = r.getContentAsString();
                return esperado.equals(JsonPath.<String>read(ultimo[0], "$.estado"));
            });
        } catch (org.awaitility.core.ConditionTimeoutException e) {
            Assertions.fail("El envío " + uuid + " no llegó a " + esperado + ". Último estado: " + ultimo[0]);
        }
        return ultimo[0];
    }
}
