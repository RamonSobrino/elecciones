package es.interventores.servidor.servicio;

import es.interventores.servidor.dominio.*;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Carga la participación de la elección de referencia (2023) desde {@code prueba/participacion-2023.csv}
 * ({@code ine;hora;censo;votantes}, hora = 14, 18 o FINAL) si la tabla está vacía. Con {@code ine=33} la fila es de
 * toda Asturias (sin concejo): solo sirve para la comparativa del bloque {@code asturias}. Es tolerante: si el fichero no
 * existe, o una fila no es válida (concejo desconocido, hora no admitida, números mal formados, repetida), se
 * ignora; simplemente no habrá referencia.
 */
@Order(4)
@Component
public class CargadorReferencia implements ApplicationRunner {
    private static final Logger log = LoggerFactory.getLogger(CargadorReferencia.class);
    /** INE de la fila que representa a toda Asturias (no es el de ningún concejo). */
    public static final String INE_ASTURIAS = "33";
    static final Set<String> HORAS = Set.of("14", "18", "FINAL");

    private final ParticipacionReferenciaRepository referencias;
    private final ConcejoRepository concejos;
    private final TransactionTemplate tx;
    private final Resource fichero;
    private final String eleccion;

    public CargadorReferencia(ParticipacionReferenciaRepository referencias, ConcejoRepository concejos,
                              TransactionTemplate tx,
                              @Value("${interventores.referencia.fichero:classpath:prueba/participacion-2023.csv}") Resource fichero,
                              @Value("${interventores.referencia.eleccion:Autonómicas 2023}") String eleccion) {
        this.referencias = referencias;
        this.concejos = concejos;
        this.tx = tx;
        this.fichero = fichero;
        this.eleccion = eleccion;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (referencias.count() > 0) return;
        int n = cargar(fichero, eleccion);
        if (n > 0) log.info("Participación de referencia ({}): cargadas {} filas", eleccion, n);
    }

    /** Carga un CSV y devuelve cuántas filas válidas ha guardado. */
    public int cargar(Resource recurso, String etiqueta) {
        if (recurso == null || !recurso.exists()) return 0;
        Map<String, Concejo> porIne = new HashMap<>();
        concejos.findAll().forEach(c -> porIne.put(c.getIne(), c));
        List<ParticipacionReferencia> filas = new ArrayList<>();
        Set<String> vistas = new HashSet<>();
        // Las que ya están guardadas con esta etiqueta no se repiten (hay un índice único).
        referencias.todas().stream().filter(x -> etiqueta.equals(x.getEleccion()))
                .forEach(x -> vistas.add((x.getConcejo() == null ? INE_ASTURIAS : x.getConcejo().getIne()) + "|" + x.getHora()));
        try (BufferedReader r = new BufferedReader(new InputStreamReader(recurso.getInputStream(), StandardCharsets.UTF_8))) {
            r.readLine(); // cabecera
            String linea;
            while ((linea = r.readLine()) != null) {
                String[] p = linea.trim().split(";", -1);
                if (p.length < 4) continue;
                String ine = p[0].trim();
                boolean asturias = INE_ASTURIAS.equals(ine);
                Concejo c = porIne.get(ine);
                String hora = p[1].trim().toUpperCase(Locale.ROOT);
                if ((c == null && !asturias) || !HORAS.contains(hora)) continue;
                int censo;
                int votantes;
                try {
                    censo = Integer.parseInt(p[2].trim());
                    votantes = Integer.parseInt(p[3].trim());
                } catch (NumberFormatException e) {
                    continue;
                }
                if (censo <= 0 || votantes < 0 || votantes > censo) continue;
                if (!vistas.add(ine + "|" + hora)) continue;
                filas.add(new ParticipacionReferencia(etiqueta, c, hora, censo, votantes));
            }
        } catch (IOException e) {
            log.warn("No se pudo leer la participación de referencia {}: {}", recurso, e.toString());
            return 0;
        }
        tx.executeWithoutResult(s -> referencias.saveAll(filas));
        return filas.size();
    }
}
