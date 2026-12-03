package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.dominio.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("dev")
class ConcurrenciaTest {
    // Esta mesa (Valdés) solo la usan estas pruebas; envía coordinación, que puede enviar a cualquier mesa.
    static final String MESA = "33-076-01-001-A";

    @Autowired MockMvc mvc;
    @Autowired EnvioRepository envios;
    @Autowired MesaRepository mesas;
    @Autowired org.springframework.transaction.support.TransactionTemplate tx;

    private String token() throws Exception {
        String cuerpo = mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"coordinacion\",\"password\":\"cambiar-esto\"}"))
                .andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.<String>read(cuerpo, "$.token");
    }

    private int enviar(String token, UUID uuid, String tipo, int votantes) throws Exception {
        String cuerpo = """
                {"uuidCliente":"%s","mesa":"%s","tipo":"%s","votantes":%d,"creadoEnMovil":"2026-05-17T14:00:00+02:00"}
                """.formatted(uuid, MESA, tipo, votantes);
        return mvc.perform(post("/envios").header("Authorization", token).contentType(MediaType.APPLICATION_JSON)
                .content(cuerpo)).andReturn().getResponse().getStatus();
    }

    private List<Integer> lanzar(int hilos, java.util.function.IntFunction<Callable<Integer>> tarea) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(hilos);
        CountDownLatch salida = new CountDownLatch(1);
        List<Future<Integer>> futuros = new ArrayList<>();
        for (int i = 0; i < hilos; i++) {
            Callable<Integer> t = tarea.apply(i);
            futuros.add(pool.submit(() -> { salida.await(); return t.call(); }));
        }
        salida.countDown();
        List<Integer> estados = new ArrayList<>();
        for (Future<Integer> f : futuros) estados.add(f.get(60, TimeUnit.SECONDS));
        pool.shutdown();
        return estados;
    }

    @Test
    void veinteHilosConElMismoUuidGuardanUnSoloEnvio() throws Exception {
        String token = token();
        UUID uuid = UUID.randomUUID();
        List<Integer> estados = lanzar(20, i -> () -> enviar(token, uuid, "PARTICIPACION_18", 77));
        assertTrue(estados.stream().allMatch(s -> s == 201 || s == 200), "Estados: " + estados);
        assertEquals(1, estados.stream().filter(s -> s == 201).count(), "Estados: " + estados);
        assertEquals(1, envios.findAll().stream().filter(e -> e.getUuidCliente().equals(uuid)).count());
    }

    @Test
    void diezHilosConUuidDistintosDanVersionesSinHuecos() throws Exception {
        String token = token();
        List<Integer> estados = lanzar(10, i -> () -> enviar(token, UUID.randomUUID(), "PARTICIPACION_14", 10 + i));
        assertTrue(estados.stream().allMatch(s -> s == 201), "Estados: " + estados);
        List<Integer> versiones = tx.execute(st -> envios.findAll().stream()
                .filter(e -> e.getMesa().getCodigo().equals(MESA) && e.getTipo() == TipoEnvio.PARTICIPACION_14)
                .map(Envio::getVersion).sorted().toList());
        assertEquals(List.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), versiones);
    }
}
