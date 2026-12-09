package es.interventores.servidor.demo;

import es.interventores.servidor.servicio.CacheCandidaturas;
import es.interventores.servidor.servicio.ServicioZonas;
import es.interventores.servidor.dominio.*;
import java.util.List;
import es.interventores.servidor.seguridad.PropiedadesInterventores;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Crea datos de ejemplo al arrancar, solo con interventores.datos-demo=true y la base vacía.
 * Se ejecuta antes que {@link DatosPrueba}: si ambos están activos, gana este y DatosPrueba no hace nada.
 */
@Order(1)
@Component
public class DatosDemo implements ApplicationRunner {
    private final PropiedadesInterventores props;
    private final CircunscripcionRepository circunscripciones;
    private final MesaRepository mesas;
    private final ConcejoRepository concejos;
    private final CandidaturaRepository candidaturas;
    private final InterventorRepository interventores;
    private final PasswordEncoder encoder;
    private final TransactionTemplate tx;
    private final CacheCandidaturas cacheCandidaturas;
    private final ServicioZonas servicioZonas;
    private final ZonaRepository zonas;
    private final ParticipacionReferenciaRepository referencias;
    private final String eleccionReferencia;

    public DatosDemo(PropiedadesInterventores props, CircunscripcionRepository circunscripciones, MesaRepository mesas,
                     ConcejoRepository concejos, CandidaturaRepository candidaturas, InterventorRepository interventores,
                     PasswordEncoder encoder, TransactionTemplate tx, CacheCandidaturas cacheCandidaturas,
                     ServicioZonas servicioZonas, ZonaRepository zonas, ParticipacionReferenciaRepository referencias,
                     @Value("${interventores.referencia.eleccion:Autonómicas 2023}") String eleccionReferencia) {
        this.servicioZonas = servicioZonas;
        this.zonas = zonas;
        this.referencias = referencias;
        this.eleccionReferencia = eleccionReferencia;
        this.props = props;
        this.circunscripciones = circunscripciones;
        this.mesas = mesas;
        this.concejos = concejos;
        this.candidaturas = candidaturas;
        this.interventores = interventores;
        this.encoder = encoder;
        this.tx = tx;
        this.cacheCandidaturas = cacheCandidaturas;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!props.datosDemo()) return;
        tx.executeWithoutResult(s -> {
            if (circunscripciones.count() > 0 || interventores.count() > 0) return;
            Circunscripcion central = circunscripciones.save(new Circunscripcion("Central", 34));
            Circunscripcion occidental = circunscripciones.save(new Circunscripcion("Occidental", 6));
            circunscripciones.save(new Circunscripcion("Oriental", 5));

            List<Concejo> cjs = List.of(concejos.save(new Concejo("33044", "Oviedo", 21)),
                    concejos.save(new Concejo("33024", "Gijón", 21)),
                    concejos.save(new Concejo("33076", "Valdés", 21)));

            Mesa m1 = mesas.save(new Mesa("33-044-01-001-A", "Oviedo", central, "Colegio de ejemplo de Oviedo", 500));
            Mesa m2 = mesas.save(new Mesa("33-024-02-003-B", "Gijón", central, "Colegio de ejemplo de Gijón", 480));
            mesas.save(new Mesa("33-076-01-001-A", "Valdés", occidental, "Colegio de ejemplo de Valdés", 300));

            candidaturas.save(new Candidatura("PARTIDO-A", "Partido A (ficticio)", 1));
            candidaturas.save(new Candidatura("PARTIDO-B", "Partido B (ficticio)", 2));
            candidaturas.save(new Candidatura("PARTIDO-C", "Partido C (ficticio)", 3));

            // Candidaturas municipales ficticias, propias de cada concejo.
            for (Concejo c : cjs) {
                candidaturas.save(new Candidatura("PARTIDO-A", "Partido A (ficticio)", 1, c));
                candidaturas.save(new Candidatura("PARTIDO-B", "Partido B (ficticio)", 2, c));
                candidaturas.save(new Candidatura("LOCAL-X", "Agrupación local de " + c.getNombre() + " (ficticia)", 3, c));
            }

            interventores.save(new Interventor("coordinacion", "Coordinación", "600000000",
                    encoder.encode("cambiar-esto"), true));
            Interventor ana = new Interventor("ana", "Ana", "600000001", encoder.encode("clave-ana"), false);
            ana.getMesas().add(m1);
            interventores.save(ana);
            Interventor luis = new Interventor("luis", "Luis", "600000002", encoder.encode("clave-luis"), false);
            luis.getMesas().add(m2);
            interventores.save(luis);
            // Apoderado de ejemplo: puede enviar datos de todas las mesas de Oviedo y Gijón.
            Interventor pedro = new Interventor("pedro", "Pedro", "600000003", encoder.encode("clave-pedro"), Perfil.APODERADO);
            pedro.getConcejos().add(cjs.get(0));
            pedro.getConcejos().add(cjs.get(1));
            interventores.save(pedro);

            // Zonas (Juntas Electorales de Zona) para los concejos de ejemplo y un coordinador de la zona de Oviedo.
            servicioZonas.inicializar();
            Interventor zonaOviedo = new Interventor("zona-oviedo", "Coordinador de zona de Oviedo", "600000004",
                    encoder.encode("clave-zona"), Perfil.COORDINADOR_ZONA);
            zonas.findByCodigo("JEZ-10").ifPresent(z -> zonaOviedo.getZonas().add(z));
            interventores.save(zonaOviedo);

            // Participación de referencia (ficticia) para comparar: 14 h, 18 h y final.
            int[][] censos = {{173514, 48000, 79000, 108000}, {220525, 61000, 100000, 139000}, {9530, 2700, 4400, 6000}};
            for (int i = 0; i < cjs.size(); i++) {
                String[] horas = {"14", "18", "FINAL"};
                for (int h = 0; h < horas.length; h++) {
                    referencias.save(new ParticipacionReferencia(eleccionReferencia, cjs.get(i), horas[h],
                            censos[i][0], censos[i][h + 1]));
                }
            }
        });
        cacheCandidaturas.invalidar();
    }
}
