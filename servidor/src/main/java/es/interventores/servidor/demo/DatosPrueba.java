package es.interventores.servidor.demo;

import es.interventores.servidor.dominio.*;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Datos de PRUEBA GENERAL de Asturias: 78 concejos reales (fichero {@code prueba/concejos-asturias.csv}),
 * unas 1.430 mesas ficticias (una por cada 600 electores del concejo, redondeando hacia arriba),
 * un interventor por mesa ({@code i0001}, {@code i0002}...) y el usuario {@code coordinacion}.
 *
 * <p>Solo actúa con {@code interventores.datos-prueba=true} (variable DATOS_PRUEBA) y con la base vacía
 * (sin circunscripciones ni interventores). Se ejecuta después de {@link DatosDemo}: si ambos están activos,
 * gana DatosDemo (crea datos primero) y este no hace nada.
 *
 * <p>Las claves salen de {@code interventores.clave-prueba} (CLAVE_PRUEBA) y
 * {@code interventores.clave-coordinacion} (CLAVE_COORDINACION); son obligatorias, de 8 caracteres o más.
 * Nunca se escriben en el registro.
 */
@Order(2)
@Component
public class DatosPrueba implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(DatosPrueba.class);
    static final int ELECTORES_POR_MESA = 600;
    static final int MESAS_POR_COLEGIO = 4;

    private final boolean activo;
    private final String clavePrueba;
    private final String claveCoordinacion;
    private final CircunscripcionRepository circunscripciones;
    private final MesaRepository mesas;
    private final CandidaturaRepository candidaturas;
    private final InterventorRepository interventores;
    private final PasswordEncoder encoder;
    private final TransactionTemplate tx;

    public DatosPrueba(@Value("${interventores.datos-prueba:false}") boolean activo,
                       @Value("${interventores.clave-prueba:}") String clavePrueba,
                       @Value("${interventores.clave-coordinacion:}") String claveCoordinacion,
                       CircunscripcionRepository circunscripciones, MesaRepository mesas,
                       CandidaturaRepository candidaturas, InterventorRepository interventores,
                       PasswordEncoder encoder, TransactionTemplate tx) {
        this.activo = activo;
        this.clavePrueba = clavePrueba;
        this.claveCoordinacion = claveCoordinacion;
        this.circunscripciones = circunscripciones;
        this.mesas = mesas;
        this.candidaturas = candidaturas;
        this.interventores = interventores;
        this.encoder = encoder;
        this.tx = tx;
    }

    record Concejo(String ine, String nombre, String circunscripcion, int censo) {}

    @Override
    public void run(ApplicationArguments args) {
        if (!activo) return;
        exigirClave("interventores.clave-prueba (variable CLAVE_PRUEBA)", clavePrueba);
        exigirClave("interventores.clave-coordinacion (variable CLAVE_COORDINACION)", claveCoordinacion);
        List<Concejo> concejos = leerConcejos();

        tx.executeWithoutResult(s -> {
            if (circunscripciones.count() > 0 || interventores.count() > 0) {
                log.info("Datos de prueba: la base ya tiene datos, no se crea nada");
                return;
            }
            Map<String, Circunscripcion> circ = new HashMap<>();
            circ.put("Central", circunscripciones.save(new Circunscripcion("Central", 34)));
            circ.put("Occidental", circunscripciones.save(new Circunscripcion("Occidental", 6)));
            circ.put("Oriental", circunscripciones.save(new Circunscripcion("Oriental", 5)));

            candidaturas.saveAll(List.of(
                    new Candidatura("PSOE", "PSOE", 1),
                    new Candidatura("PP", "Partido Popular", 2),
                    new Candidatura("VOX", "Vox", 3),
                    new Candidatura("IU-CXA", "IU-Convocatoria por Asturies", 4),
                    new Candidatura("FORO", "Foro Asturias", 5),
                    new Candidatura("PODEMOS", "Podemos Asturies", 6)));

            List<Mesa> todas = new ArrayList<>();
            for (Concejo c : concejos) {
                Circunscripcion cir = circ.get(c.circunscripcion());
                if (cir == null) throw new IllegalStateException("Circunscripción desconocida en el CSV: " + c.circunscripcion());
                int n = mesasDe(c.censo());
                int base = c.censo() / n;
                int resto = c.censo() % n;
                String ine3 = c.ine().substring(c.ine().length() - 3);
                for (int sss = 1; sss <= n; sss++) {
                    String codigo = "33-%s-01-%03d-A".formatted(ine3, sss);
                    String colegio = "Colegio de prueba %d de %s".formatted((sss + MESAS_POR_COLEGIO - 1) / MESAS_POR_COLEGIO, c.nombre());
                    int censoMesa = base + (sss <= resto ? 1 : 0);
                    todas.add(new Mesa(codigo, c.nombre(), cir, colegio, censoMesa));
                }
            }
            List<Mesa> guardadas = mesas.saveAll(todas);

            // El hash BCrypt es lento a propósito: se calcula una sola vez y se reutiliza.
            String hashPrueba = encoder.encode(clavePrueba);
            List<Interventor> lista = new ArrayList<>();
            lista.add(new Interventor("coordinacion", "Coordinación", "600000000", encoder.encode(claveCoordinacion), true));
            int numero = 1;
            for (Mesa m : guardadas) {
                Interventor i = new Interventor("i%04d".formatted(numero),
                        "Interventor %d (%s)".formatted(numero, m.getConcejo()), "600000000", hashPrueba, false);
                i.getMesas().add(m);
                lista.add(i);
                numero++;
            }
            interventores.saveAll(lista);
            log.info("Datos de prueba creados: {} mesas, {} interventores y {} circunscripciones",
                    guardadas.size(), lista.size() - 1, circ.size());
        });
    }

    /** Número de mesas de un concejo: una por cada 600 electores, redondeando hacia arriba (mínimo 1). */
    static int mesasDe(int censo) {
        return Math.max(1, (censo + ELECTORES_POR_MESA - 1) / ELECTORES_POR_MESA);
    }

    private static void exigirClave(String propiedad, String valor) {
        if (valor == null || valor.length() < 8) {
            throw new IllegalStateException("Con datos de prueba activos hace falta " + propiedad + " de al menos 8 caracteres");
        }
    }

    private static List<Concejo> leerConcejos() {
        List<Concejo> res = new ArrayList<>();
        try (InputStream in = new ClassPathResource("prueba/concejos-asturias.csv").getInputStream();
             BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            String linea = r.readLine(); // cabecera
            while ((linea = r.readLine()) != null) {
                if (linea.isBlank()) continue;
                String[] p = linea.trim().split(";");
                res.add(new Concejo(p[0], p[1], p[2], Integer.parseInt(p[3])));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo leer prueba/concejos-asturias.csv", e);
        }
        return res;
    }
}
