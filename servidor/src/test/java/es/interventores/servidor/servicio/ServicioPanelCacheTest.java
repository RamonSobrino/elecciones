package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

import es.interventores.servidor.dominio.*;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Caché del panel: lo calculado se devuelve tal cual y solo se recalcula pasado el intervalo y con envíos nuevos. */
class ServicioPanelCacheTest {
    EnvioRepository envios = mock(EnvioRepository.class);
    AtomicLong reloj = new AtomicLong(1_000);
    AtomicLong version = new AtomicLong(5);
    ServicioPanel panel;

    @BeforeEach
    void preparar() {
        when(envios.maxId()).thenAnswer(i -> version.get());
        panel = spy(new ServicioPanel(envios, mock(MesaRepository.class), mock(CandidaturaRepository.class),
                mock(CircunscripcionRepository.class), mock(ConcejoRepository.class), mock(ActaFotoRepository.class), 2000, reloj::get));
        doAnswer(i -> Map.<String, Object>of("version", i.getArgument(0, Long.class))).when(panel).calcular(anyLong());
    }

    @Test
    void laPrimeraPeticionCalculaYLasSiguientesDevuelvenLoGuardado() {
        Map<String, Object> primero = panel.panel();
        version.set(9); // hay envíos nuevos, pero las peticiones no recalculan
        reloj.addAndGet(60_000);
        assertSame(primero, panel.panel());
        assertEquals(5L, panel.versionCalculada());
        verify(panel, times(1)).calcular(anyLong());
    }

    @Test
    void recalculaPasadoElIntervaloSoloSiCambioLaVersion() {
        panel.panel();
        panel.refrescar(); // sin tiempo transcurrido
        verify(panel, times(1)).calcular(anyLong());

        version.set(6);
        reloj.addAndGet(1_999);
        panel.refrescar(); // cambió la versión pero no ha pasado el intervalo
        verify(panel, times(1)).calcular(anyLong());

        reloj.addAndGet(1);
        panel.refrescar();
        verify(panel, times(2)).calcular(anyLong());
        assertEquals(6L, panel.versionCalculada());
        assertEquals(6L, panel.panel().get("version"));

        reloj.addAndGet(10_000);
        panel.refrescar(); // pasó el intervalo pero la versión es la misma
        verify(panel, times(2)).calcular(anyLong());
    }

    @Test
    void sinIntervaloSeCalculaAlPedirloSiHayCambios() {
        ServicioPanel sincrono = spy(new ServicioPanel(envios, mock(MesaRepository.class), mock(CandidaturaRepository.class),
                mock(CircunscripcionRepository.class), mock(ConcejoRepository.class), mock(ActaFotoRepository.class), 0, reloj::get));
        doAnswer(i -> Map.<String, Object>of("version", i.getArgument(0, Long.class))).when(sincrono).calcular(anyLong());
        assertEquals(5L, sincrono.panel().get("version"));
        sincrono.panel();
        verify(sincrono, times(1)).calcular(anyLong());
        version.set(7);
        assertEquals(7L, sincrono.panel().get("version"));
    }
}
