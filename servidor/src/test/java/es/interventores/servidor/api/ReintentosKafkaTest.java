package es.interventores.servidor.api;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import es.interventores.servidor.servicio.RecepcionEnvios;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

/** Un fallo temporal de la base de datos se reintenta por los topics de reintento y acaba guardándose. */
class ReintentosKafkaTest extends BaseApiTest {
    // Mesa de Valdés: solo la usan pruebas que envían con coordinación.
    static final String MESA = "33-076-01-001-A";

    @MockitoSpyBean RecepcionEnvios recepcion;

    @Test
    void falloTemporalSeReintentaYSeGuarda() throws Exception {
        doThrow(new DataAccessResourceFailureException("base de datos caída"))
                .doThrow(new DataAccessResourceFailureException("base de datos caída"))
                .doCallRealMethod().when(recepcion).recibir(any(), any());
        String coord = login("coordinacion", "cambiar-esto");
        UUID uuid = UUID.randomUUID();
        mvc.perform(post("/envios").header("Authorization", coord).contentType(MediaType.APPLICATION_JSON)
                        .content(ApiIntegracionTest.participacion(uuid, MESA, "PARTICIPACION_18", 150)))
                .andExpect(status().isAccepted());
        esperarEstado(coord, uuid, "GUARDADO");
        verify(recepcion, times(3)).recibir(any(), any());
    }
}
