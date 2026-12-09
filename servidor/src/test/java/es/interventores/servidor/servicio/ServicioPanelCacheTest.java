package es.interventores.servidor.servicio;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;

import es.interventores.servidor.servicio.CalculadorPanel.Clave;
import es.interventores.servidor.servicio.CalculadorPanel.Modelo;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Caché del panel: lo calculado se devuelve tal cual y solo se recalcula pasado el intervalo y con cambios. */
class ServicioPanelCacheTest {
    CalculadorPanel calculador = mock(CalculadorPanel.class);
    AtomicLong reloj = new AtomicLong(1_000);
    AtomicLong version = new AtomicLong(5);
    AtomicLong accesos = new AtomicLong(0);
    ServicioPanel panel;
    AmbitoCoordinacion central = AmbitoCoordinacion.central();

    @BeforeEach
    void preparar() {
        prepararCalculador();
        panel = new ServicioPanel(calculador, 2000, reloj::get);
    }

    private void prepararCalculador() {
        when(calculador.clave(anyLong())).thenAnswer(i -> new Clave(version.get(), accesos.get(), i.getArgument(0)));
        when(calculador.calcular(any())).thenAnswer(i -> {
            Modelo m = mock(Modelo.class);
            when(m.clave()).thenReturn(i.getArgument(0, Clave.class));
            return m;
        });
        when(calculador.vista(any(), any())).thenAnswer(i ->
                Map.<String, Object>of("version", i.getArgument(0, Modelo.class).clave().version(),
                        "ambito", i.getArgument(1, AmbitoCoordinacion.class).clave()));
    }

    @Test
    void laPrimeraPeticionCalculaYLasSiguientesDevuelvenLoGuardado() {
        panel.panel(central);
        version.set(9); // hay datos nuevos, pero las peticiones no recalculan
        reloj.addAndGet(60_000);
        assertEquals(5L, panel.panel(central).get("version"));
        assertEquals(5L, panel.versionCalculada());
        verify(calculador, times(1)).calcular(any());
    }

    @Test
    void recalculaPasadoElIntervaloSoloSiCambioLaVersion() {
        panel.panel(central);
        panel.refrescar(); // sin tiempo transcurrido
        verify(calculador, times(1)).calcular(any());

        version.set(6);
        reloj.addAndGet(1_999);
        panel.refrescar(); // cambió la versión pero no ha pasado el intervalo
        verify(calculador, times(1)).calcular(any());

        reloj.addAndGet(1);
        panel.refrescar();
        verify(calculador, times(2)).calcular(any());
        assertEquals(6L, panel.versionCalculada());
        assertEquals(6L, panel.panel(central).get("version"));

        reloj.addAndGet(10_000);
        panel.refrescar(); // pasó el intervalo pero nada cambió
        verify(calculador, times(2)).calcular(any());
    }

    @Test
    void unLoginOUnaEdicionDeZonasRecalculanSinCambiarLaVersionAnunciada() {
        panel.panel(central);
        reloj.addAndGet(5_000);
        accesos.set(123); // alguien ha entrado: la cobertura puede cambiar
        panel.refrescar();
        verify(calculador, times(2)).calcular(any());
        assertEquals(5L, panel.versionCalculada(), "la versión anunciada sigue siendo la de los datos");

        reloj.addAndGet(5_000);
        panel.invalidar(); // zonas o usuarios editados
        panel.refrescar();
        verify(calculador, times(3)).calcular(any());
        assertEquals(5L, panel.versionCalculada());
    }

    @Test
    void sinIntervaloSeCalculaAlPedirloSiHayCambios() {
        ServicioPanel sincrono = new ServicioPanel(calculador, 0, reloj::get);
        assertEquals(5L, sincrono.panel(central).get("version"));
        sincrono.panel(central);
        verify(calculador, times(1)).calcular(any());
        version.set(7);
        assertEquals(7L, sincrono.panel(central).get("version"));
        accesos.set(99);
        sincrono.panel(central);
        verify(calculador, times(3)).calcular(any());
    }

    @Test
    void cadaAmbitoRecibeSuVistaSobreElMismoModelo() {
        AmbitoCoordinacion zona = new AmbitoCoordinacion(false, java.util.Set.of(1L), java.util.Set.of(10L, 11L),
                java.util.Set.of("A", "B"));
        assertEquals("*", panel.panel(central).get("ambito"));
        assertEquals("10,11", panel.panel(zona).get("ambito"));
        verify(calculador, times(1)).calcular(any());
    }
}
