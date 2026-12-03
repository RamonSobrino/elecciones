package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.dominio.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

class ConcurrenciaTest extends BaseApiTest {
    // Esta mesa (Valdés) solo la usan estas pruebas; envía coordinación, que puede enviar a cualquier mesa.
    static final String MESA = "33-076-01-001-A";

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
        // 202 si aún no estaba guardado; 200 (duplicado) si otro hilo ya lo había guardado.
        assertTrue(estados.stream().allMatch(s -> s == 202 || s == 200), "Estados: " + estados);
        esperarEstado(token, uuid, "GUARDADO");
        // Aunque se publicaran varios mensajes con el mismo uuid, el consumidor es idempotente.
        assertEquals(1, envios.findAll().stream().filter(e -> e.getUuidCliente().equals(uuid)).count());
    }

    @Test
    void diezHilosConUuidDistintosDanVersionesSinHuecos() throws Exception {
        String token = token();
        List<UUID> uuids = java.util.stream.IntStream.range(0, 10).mapToObj(i -> UUID.randomUUID()).toList();
        List<Integer> estados = lanzar(10, i -> () -> enviar(token, uuids.get(i), "PARTICIPACION_14", 10 + i));
        assertTrue(estados.stream().allMatch(s -> s == 202), "Estados: " + estados);
        for (UUID uuid : uuids) esperarEstado(token, uuid, "GUARDADO");
        List<Integer> versiones = tx.execute(st -> envios.findAll().stream()
                .filter(e -> e.getMesa().getCodigo().equals(MESA) && e.getTipo() == TipoEnvio.PARTICIPACION_14)
                .map(Envio::getVersion).sorted().toList());
        assertEquals(List.of(1, 2, 3, 4, 5, 6, 7, 8, 9, 10), versiones);
    }
}
