package es.interventores.servidor.servicio;

import es.interventores.servidor.servicio.CalculadorPanel.Clave;
import es.interventores.servidor.servicio.CalculadorPanel.Modelo;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.LongSupplier;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

/**
 * Panel de coordinación: totales por Asturias, circunscripción, zona, concejo y mesa, con el reparto D'Hondt en
 * caliente (ver {@code docs/dashboard.md}). El modelo de toda Asturias lo calcula {@link CalculadorPanel} en segundo
 * plano (como mucho cada {@code interventores.panel.intervalo-ms}, y solo si hay datos nuevos) y las peticiones
 * reciben la vista de su ámbito sobre el último modelo, con su versión (suma de los últimos ids de envío, documento,
 * constitución y cambio de incidencia). El filtrado por zona no recalcula nada: se cachea por versión y ámbito.
 */
@Service
public class ServicioPanel {
    private static final Logger log = LoggerFactory.getLogger(ServicioPanel.class);

    /** Barrera de los concejos: 5 % de los votos válidos (LOREG art. 180). */
    public static final double BARRERA_CONCEJALES = CalculadorPanel.BARRERA_CONCEJALES;

    /** Modelo calculado y el instante en que terminó. */
    private record Calculado(Clave clave, Modelo modelo, long instante) {}

    private final CalculadorPanel calculador;
    private final AtomicReference<Calculado> cache = new AtomicReference<>();
    private final AtomicLong generacion = new AtomicLong();
    private final long intervaloMs;
    private final LongSupplier reloj;
    private ScheduledExecutorService planificador;

    @Autowired
    public ServicioPanel(CalculadorPanel calculador, @Value("${interventores.panel.intervalo-ms:2000}") long intervaloMs) {
        this(calculador, intervaloMs, System::currentTimeMillis);
    }

    ServicioPanel(CalculadorPanel calculador, long intervaloMs, LongSupplier reloj) {
        this.calculador = calculador;
        this.intervaloMs = intervaloMs;
        this.reloj = reloj;
    }

    /** Arranca el cálculo en segundo plano (hilo propio, para no bloquear los avisos ni los reintentos de Kafka). */
    @PostConstruct
    void iniciar() {
        if (intervaloMs <= 0) return;
        long tick = Math.min(500, intervaloMs);
        planificador = Executors.newSingleThreadScheduledExecutor(r -> {
            Thread t = new Thread(r, "panel-calculo");
            t.setDaemon(true);
            return t;
        });
        planificador.scheduleWithFixedDelay(this::refrescar, tick, tick, TimeUnit.MILLISECONDS);
    }

    @PreDestroy
    void parar() {
        if (planificador != null) planificador.shutdownNow();
    }

    /** Fuerza el recálculo en el próximo ciclo (se llama al editar zonas o usuarios). */
    public void invalidar() {
        generacion.incrementAndGet();
    }

    /** Versión actual: suma de los últimos ids de envío, documento, constitución y cambio de incidencia. */
    public long version() {
        return calculador.version();
    }

    /**
     * Último panel calculado para el ámbito, sin esperar a que se actualice. Solo la primera vez (si no hay ninguno)
     * se calcula en la propia petición. Con {@code interventores.panel.intervalo-ms=0} se calcula al pedirlo si hay
     * cambios.
     */
    public Map<String, Object> panel(AmbitoCoordinacion ambito) {
        Calculado c = actual();
        return calculador.vista(c.modelo(), ambito);
    }

    /** Versión del último panel calculado: es la que se anuncia a los clientes (nunca una más nueva). */
    public long versionCalculada() {
        return actual().clave().version();
    }

    private Calculado actual() {
        Calculado c = cache.get();
        if (intervaloMs <= 0) {
            Clave k = calculador.clave(generacion.get());
            return c != null && c.clave().equals(k) ? c : calcularYGuardar(k);
        }
        return c != null ? c : calcularYGuardar(calculador.clave(generacion.get()));
    }

    /** Tarea de fondo: recalcula si ha pasado el intervalo desde el último cálculo y hay cambios. */
    void refrescar() {
        try {
            Calculado c = cache.get();
            if (c == null || reloj.getAsLong() - c.instante() < intervaloMs) return;
            Clave k = calculador.clave(generacion.get());
            if (!k.equals(c.clave())) calcularYGuardar(k);
        } catch (RuntimeException e) {
            log.warn("No se pudo recalcular el panel: {}", e.toString());
        }
    }

    private synchronized Calculado calcularYGuardar(Clave clave) {
        Calculado c = cache.get();
        if (c != null && c.clave().equals(clave)) return c;
        Modelo modelo = calculador.calcular(clave);
        Calculado nuevo = new Calculado(clave, modelo, reloj.getAsLong());
        cache.set(nuevo);
        return nuevo;
    }

    /** Reparto de concejales con el escrutinio municipal (D'Hondt, barrera del 5 %). */
    static Map<String, Object> repartoConcejales(Map<String, Long> votos, long blancos, int concejales) {
        return CalculadorPanel.repartoConcejales(votos, blancos, concejales);
    }
}
