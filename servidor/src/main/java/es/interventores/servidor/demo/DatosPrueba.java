package es.interventores.servidor.demo;

import es.interventores.servidor.servicio.CacheCandidaturas;
import es.interventores.servidor.servicio.ServicioZonas;
import es.interventores.servidor.dominio.*;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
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
 * las mesas, un interventor por mesa ({@code i0001}, {@code i0002}...), un apoderado por concejo
 * ({@code a33044}...), un coordinador de zona por Junta Electoral de Zona ({@code z01}..{@code z18}) y el usuario
 * {@code coordinacion}. Una de cada 50 mesas (2 %) no tiene interventor asignado (su usuario existe, sin mesa).
 *
 * <p>Las mesas salen de {@code prueba/mesas-asturias.csv}
 * ({@code ine;distrito;seccion;mesa;censo;local;direccion;localidad}): las 1.443 mesas oficiales de la relación de
 * secciones, mesas y locales del BOPA (el censo por mesa es una estimación). Si ese fichero no existe, se estiman
 * desde las 832 secciones censales de {@code prueba/secciones-asturias-2023.csv}
 * ({@code ine;distrito;seccion;censo}): una mesa por cada 800 electores, redondeando hacia arriba (1.456 mesas), con
 * letra {@code U} si la sección tiene una sola mesa y {@code A}, {@code B}... si tiene varias.
 * El código de mesa es {@code 33-<ine3>-<distrito>-<seccion>-<letra>}.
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
    static final int ELECTORES_POR_MESA = 800;
    /** Una de cada 50 mesas (2 %) se queda sin interventor asignado. */
    static final int MESAS_SIN_INTERVENTOR = 50;

    private final boolean activo;
    private final String clavePrueba;
    private final String claveCoordinacion;
    private final CircunscripcionRepository circunscripciones;
    private final MesaRepository mesas;
    private final ConcejoRepository concejosRepo;
    private final CandidaturaRepository candidaturas;
    private final InterventorRepository interventores;
    private final PasswordEncoder encoder;
    private final TransactionTemplate tx;
    private final CacheCandidaturas cacheCandidaturas;
    private final ServicioZonas servicioZonas;
    private final ZonaRepository zonas;

    public DatosPrueba(@Value("${interventores.datos-prueba:false}") boolean activo,
                       @Value("${interventores.clave-prueba:}") String clavePrueba,
                       @Value("${interventores.clave-coordinacion:}") String claveCoordinacion,
                       CircunscripcionRepository circunscripciones, MesaRepository mesas,
                       ConcejoRepository concejosRepo, CandidaturaRepository candidaturas, InterventorRepository interventores,
                       PasswordEncoder encoder, TransactionTemplate tx, CacheCandidaturas cacheCandidaturas,
                       ServicioZonas servicioZonas, ZonaRepository zonas) {
        this.servicioZonas = servicioZonas;
        this.zonas = zonas;
        this.activo = activo;
        this.clavePrueba = clavePrueba;
        this.claveCoordinacion = claveCoordinacion;
        this.circunscripciones = circunscripciones;
        this.mesas = mesas;
        this.concejosRepo = concejosRepo;
        this.candidaturas = candidaturas;
        this.interventores = interventores;
        this.encoder = encoder;
        this.tx = tx;
        this.cacheCandidaturas = cacheCandidaturas;
    }

    record FilaConcejo(String ine, String nombre, String circunscripcion, int censo, int concejales) {}

    /** Una mesa lista para crear: sección censal, letra y censo. */
    record MesaCsv(String ine, String distrito, String seccion, String mesa, int censo,
                   String local, String direccion, String localidad) {}

    @Override
    public void run(ApplicationArguments args) {
        if (!activo) return;
        exigirClave("interventores.clave-prueba (variable CLAVE_PRUEBA)", clavePrueba);
        exigirClave("interventores.clave-coordinacion (variable CLAVE_COORDINACION)", claveCoordinacion);
        Map<String, FilaConcejo> concejos = leerConcejos();
        List<MesaCsv> filasMesas = leerMesas();

        tx.executeWithoutResult(s -> {
            if (circunscripciones.count() > 0 || interventores.count() > 0) {
                // Despliegues anteriores a la tabla concejo: se completa solo esa tabla.
                boolean concejosCreados = false;
                if (concejosRepo.count() == 0 && mesas.count() > 0) {
                    concejosRepo.saveAll(filasConcejo(concejos));
                    log.info("Datos de prueba: creados {} concejos con su número de concejales", concejos.size());
                    concejosCreados = true;
                }
                // Despliegues anteriores a los apoderados: se crean los que falten (uno por concejo).
                int nuevos = mesas.count() > 0 ? completarApoderados() : 0;
                if (nuevos > 0) log.info("Datos de prueba: creados {} apoderados que faltaban", nuevos);
                // Despliegues anteriores a las zonas: se crean los coordinadores de zona que falten.
                int coordinadores = mesas.count() > 0 ? completarCoordinadoresZona() : 0;
                if (coordinadores > 0) log.info("Datos de prueba: creados {} coordinadores de zona que faltaban", coordinadores);
                if (!concejosCreados && nuevos == 0 && coordinadores == 0) log.info("Datos de prueba: la base ya tiene datos, no se crea nada");
                return;
            }
            List<Concejo> guardados = concejosRepo.saveAll(filasConcejo(concejos));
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

            candidaturas.saveAll(candidaturasMunicipales(guardados, concejos));

            List<Mesa> todas = new ArrayList<>();
            for (MesaCsv f : filasMesas) {
                FilaConcejo c = concejos.get(f.ine());
                if (c == null) throw new IllegalStateException("Concejo desconocido en el CSV de mesas: " + f.ine());
                Circunscripcion cir = circ.get(c.circunscripcion());
                if (cir == null) throw new IllegalStateException("Circunscripción desconocida en el CSV: " + c.circunscripcion());
                String ine3 = f.ine().substring(f.ine().length() - 3);
                String codigo = "33-%s-%s-%s-%s".formatted(ine3, f.distrito(), f.seccion(), f.mesa());
                String colegio = f.local() != null ? f.local()
                        : "Local de la sección %s-%s (%s)".formatted(f.distrito(), f.seccion(), c.nombre());
                todas.add(new Mesa(codigo, c.nombre(), cir, colegio, f.censo(), f.direccion(), f.localidad()));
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
                // Una de cada MESAS_SIN_INTERVENTOR mesas (2 %) queda sin interventor asignado, para que el semáforo
                // de cobertura tenga ámbar. El usuario iNNNN existe igual (sin mesa), así simular.py funciona igual.
                if (numero % MESAS_SIN_INTERVENTOR != 0) i.getMesas().add(m);
                lista.add(i);
                numero++;
            }
            interventores.saveAll(lista);
            int apoderados = completarApoderados();
            int coordinadores = completarCoordinadoresZona();
            log.info("Datos de prueba creados: {} mesas, {} interventores, {} apoderados, {} coordinadores de zona y {} circunscripciones",
                    guardadas.size(), lista.size() - 1, apoderados, coordinadores, circ.size());
        });
        cacheCandidaturas.invalidar();
    }

    /**
     * Crea un apoderado por concejo ({@code a} + ine de 5 cifras, p. ej. {@code a33044}) con la clave de prueba,
     * asignado a su concejo, para los concejos que aún no lo tienen. Devuelve cuántos ha creado.
     */
    private int completarApoderados() {
        String hash = null;
        List<Interventor> nuevos = new ArrayList<>();
        for (Concejo c : concejosRepo.findAll()) {
            String usuario = "a" + c.getIne();
            if (interventores.existsByUsuario(usuario)) continue;
            if (hash == null) hash = encoder.encode(clavePrueba);
            Interventor a = new Interventor(usuario, "Apoderado de " + c.getNombre(), "600000000", hash, Perfil.APODERADO);
            a.getConcejos().add(c);
            nuevos.add(a);
        }
        interventores.saveAll(nuevos);
        return nuevos.size();
    }

    private static final java.util.regex.Pattern CODIGO_ZONA = java.util.regex.Pattern.compile("JEZ-(\\d+)");

    /**
     * Crea un coordinador de zona por cada Junta Electoral de Zona ({@code z} + número, {@code z01}..{@code z18}) con
     * la clave de prueba, asignado a su zona, para las que aún no lo tienen. Antes asegura que las zonas existen
     * (las precarga también {@code InicializadorZonas}, que se ejecuta después). Devuelve cuántos ha creado.
     */
    private int completarCoordinadoresZona() {
        servicioZonas.inicializar();
        String hash = null;
        List<Interventor> nuevos = new ArrayList<>();
        for (Zona z : zonas.findAllByOrderByOrdenAscNombreAsc()) {
            var m = CODIGO_ZONA.matcher(z.getCodigo());
            if (!m.matches()) continue;
            String usuario = "z" + (m.group(1).length() < 2 ? "0" + m.group(1) : m.group(1));
            if (interventores.existsByUsuario(usuario)) continue;
            if (hash == null) hash = encoder.encode(clavePrueba);
            Interventor c = new Interventor(usuario, "Coordinador de zona de " + z.getNombre(), "600000000", hash,
                    Perfil.COORDINADOR_ZONA);
            c.getZonas().add(z);
            nuevos.add(c);
        }
        interventores.saveAll(nuevos);
        return nuevos.size();
    }

    /**
     * Candidaturas municipales ficticias de prueba: PSOE, PP, VOX e IU-CXA en todos los concejos; FORO con censo
     * de 5.000 o más; PODEMOS con 20.000 o más; y una agrupación vecinal local ("AV") en cada uno.
     */
    static List<Candidatura> candidaturasMunicipales(List<Concejo> guardados, Map<String, FilaConcejo> filas) {
        Map<String, Integer> censoPorIne = new HashMap<>();
        filas.values().forEach(f -> censoPorIne.put(f.ine(), f.censo()));
        List<Candidatura> res = new ArrayList<>();
        for (Concejo c : guardados) {
            int censo = censoPorIne.getOrDefault(c.getIne(), 0);
            int orden = 1;
            res.add(new Candidatura("PSOE", "PSOE", orden++, c));
            res.add(new Candidatura("PP", "Partido Popular", orden++, c));
            res.add(new Candidatura("VOX", "Vox", orden++, c));
            res.add(new Candidatura("IU-CXA", "IU-Convocatoria por Asturies", orden++, c));
            if (censo >= 5000) res.add(new Candidatura("FORO", "Foro Asturias", orden++, c));
            if (censo >= 20000) res.add(new Candidatura("PODEMOS", "Podemos Asturies", orden++, c));
            res.add(new Candidatura("AV", "Agrupación vecinal de " + c.getNombre(), orden, c));
        }
        return res;
    }

    private static List<es.interventores.servidor.dominio.Concejo> filasConcejo(Map<String, FilaConcejo> concejos) {
        return concejos.values().stream()
                .map(c -> new es.interventores.servidor.dominio.Concejo(c.ine(), c.nombre(), c.concejales())).toList();
    }

    /** Número de mesas de una sección: una por cada 800 electores, redondeando hacia arriba (mínimo 1). */
    static int mesasDe(int censo) {
        return Math.max(1, (censo + ELECTORES_POR_MESA - 1) / ELECTORES_POR_MESA);
    }

    /** Mesas oficiales si existe prueba/mesas-asturias.csv; si no, estimadas desde las secciones. */
    private static List<MesaCsv> leerMesas() {
        return leerMesas(new ClassPathResource("prueba/mesas-asturias.csv"),
                new ClassPathResource("prueba/secciones-asturias-2023.csv"));
    }

    static List<MesaCsv> leerMesas(ClassPathResource oficiales, ClassPathResource secciones) {
        List<MesaCsv> res = new ArrayList<>();
        if (oficiales.exists()) {
            for (String[] p : leerCsv(oficiales)) {
                res.add(new MesaCsv(p[0], p[1], p[2], p[3], Integer.parseInt(p[4]), p[5], vacioANulo(p[6]), vacioANulo(p[7])));
            }
            return res;
        }
        for (String[] p : leerCsv(secciones)) {
            int censo = Integer.parseInt(p[3]);
            int n = mesasDe(censo);
            int base = censo / n;
            int resto = censo % n;
            for (int i = 0; i < n; i++) {
                String letra = n == 1 ? "U" : String.valueOf((char) ('A' + i));
                res.add(new MesaCsv(p[0], p[1], p[2], letra, base + (i < resto ? 1 : 0), null, null, null));
            }
        }
        return res;
    }

    /** En el CSV oficial algunas mesas no traen dirección o localidad: se guardan como nulas. */
    private static String vacioANulo(String s) {
        return s == null || s.isBlank() ? null : s;
    }

    private static void exigirClave(String propiedad, String valor) {
        if (valor == null || valor.length() < 8) {
            throw new IllegalStateException("Con datos de prueba activos hace falta " + propiedad + " de al menos 8 caracteres");
        }
    }

    private static Map<String, FilaConcejo> leerConcejos() {
        Map<String, FilaConcejo> res = new LinkedHashMap<>();
        for (String[] p : leerCsv(new ClassPathResource("prueba/concejos-asturias.csv"))) {
            res.put(p[0], new FilaConcejo(p[0], p[1], p[2], Integer.parseInt(p[3]), Integer.parseInt(p[4])));
        }
        return res;
    }

    /** Filas de un CSV con ';' y cabecera (se ignora la cabecera y las líneas en blanco). */
    private static List<String[]> leerCsv(ClassPathResource recurso) {
        List<String[]> res = new ArrayList<>();
        try (InputStream in = recurso.getInputStream();
             BufferedReader r = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8))) {
            r.readLine(); // cabecera
            String linea;
            while ((linea = r.readLine()) != null) {
                if (linea.isBlank()) continue;
                res.add(linea.trim().split(";", -1));
            }
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo leer " + recurso.getPath(), e);
        }
        return res;
    }
}
