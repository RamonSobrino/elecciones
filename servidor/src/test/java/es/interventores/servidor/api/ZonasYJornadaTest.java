package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.dominio.*;
import es.interventores.servidor.servicio.CargadorReferencia;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/**
 * Zonas, ámbito del coordinador de zona, constitución, incidencias, participación comparada, cobertura y documentos.
 * Base H2 propia con los datos demo (3 mesas: Oviedo/ana, Gijón/luis y Valdés sin nadie, cuyo INE de ejemplo, 33076,
 * es en el catálogo oficial el de Villaviciosa y por eso cae en la zona JEZ-17; pedro es apoderado de Oviedo y
 * Gijón; zona-oviedo coordina la zona de Oviedo). Las pruebas van en orden porque comparten esa base.
 */
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:zonasjornada;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "interventores.kafka.espera-ms=100",
        "interventores.kafka.multiplicador=2",
        "interventores.kafka.intentos=3",
        "interventores.panel.intervalo-ms=0",
        "interventores.actas.max-bytes=20000"})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ZonasYJornadaTest extends BaseApiTest {
    static final String OVIEDO = "33-044-01-001-A";
    static final String GIJON = "33-024-02-003-B";
    static final String VALDES = "33-076-01-001-A";

    static final Path DIRECTORIO = crearDirectorio();

    private static Path crearDirectorio() {
        try {
            Path p = Files.createTempDirectory("zonas-test");
            p.toFile().deleteOnExit();
            return p;
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @DynamicPropertySource
    static void propiedades(DynamicPropertyRegistry r) {
        r.add("interventores.actas.directorio", () -> DIRECTORIO.toString());
    }

    @Autowired InterventorRepository usuarios;
    @Autowired ZonaRepository zonas;
    @Autowired ConcejoRepository concejos;
    @Autowired ParticipacionReferenciaRepository referencias;
    @Autowired CargadorReferencia cargador;

    // ------------------------------------------------------------------ ayudas

    private String central() throws Exception { return login("coordinacion", "cambiar-esto"); }

    private String zonaOviedo() throws Exception { return login("zona-oviedo", "clave-zona"); }

    private String leer(String url, String token) throws Exception {
        return mvc.perform(get(url).header("Authorization", token)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    private ResultActions json(org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder b, String token,
                               String cuerpo) throws Exception {
        if (cuerpo != null) b.contentType(MediaType.APPLICATION_JSON).content(cuerpo);
        return mvc.perform(b.header("Authorization", token));
    }

    private ResultActions enviar(String url, String token, String cuerpo) throws Exception {
        return json(post(url), token, cuerpo);
    }

    private ResultActions poner(String url, String token, String cuerpo) throws Exception {
        return json(put(url), token, cuerpo);
    }

    private static String q(String texto) {
        return "\"" + texto + "\"";
    }

    private static String constitucion(UUID uuid, String mesa, boolean constituida, String hora, String obs) {
        return "{\"uuidCliente\":%s,\"mesa\":%s,\"constituida\":%s,\"hora\":%s,\"observaciones\":%s,\"creadoEnMovil\":\"2026-12-09T08:30:00+01:00\"}"
                .formatted(q(uuid.toString()), q(mesa), constituida, hora == null ? "null" : q(hora),
                        obs == null ? "null" : q(obs));
    }

    private static String incidencia(UUID uuid, String mesa, String categoria, String gravedad, String descripcion) {
        return "{\"uuidCliente\":%s,\"mesa\":%s,\"categoria\":%s,\"gravedad\":%s,\"descripcion\":%s,\"creadoEnMovil\":\"2026-12-09T09:00:00+01:00\"}"
                .formatted(q(uuid.toString()), q(mesa), categoria == null ? "null" : q(categoria),
                        gravedad == null ? "null" : q(gravedad), descripcion == null ? "null" : q(descripcion));
    }

    private ResultActions subir(String token, String url, UUID uuid, String mesa, String tipo, UUID incidencia,
                                String descripcion) throws Exception {
        MockMultipartHttpServletRequestBuilder b = multipart(url)
                .file(new MockMultipartFile("foto", "x.jpg", "image/jpeg", ActasApiTest.imagen("jpg")))
                .param("uuidCliente", uuid.toString()).param("mesa", mesa).param("tipo", tipo);
        if (incidencia != null) b.param("incidencia", incidencia.toString());
        if (descripcion != null) b.param("descripcion", descripcion);
        return mvc.perform(b.header("Authorization", token));
    }

    private static <T> T leerJson(String cuerpo, String ruta) {
        return JsonPath.read(cuerpo, ruta);
    }

    /** Lee una ruta con filtros y devuelve el primer valor (los filtros de JsonPath devuelven listas). */
    private static Object primero(String json, String ruta) {
        Object r = JsonPath.read(json, ruta);
        while (r instanceof List<?> l) {
            if (l.isEmpty()) return null;
            r = l.get(0);
        }
        return r;
    }

    private static int n(String json, String ruta) {
        return ((Number) primero(json, ruta)).intValue();
    }

    private static double d(String json, String ruta) {
        return ((Number) primero(json, ruta)).doubleValue();
    }

    /** El nodo de una mesa dentro del panel. */
    private static Map<String, Object> mesaDelPanel(String panel, String codigo) {
        List<Map<String, Object>> r = JsonPath.read(panel, "$.circunscripciones[*].concejos[*].mesas[?(@.codigo=='" + codigo + "')]");
        assertEquals(1, r.size(), "la mesa " + codigo + " debe salir una vez en el panel");
        return r.get(0);
    }

    private long idUsuario(String usuario) {
        return usuarios.findByUsuario(usuario).orElseThrow().getId();
    }

    private int version(String panel) {
        return JsonPath.<Number>read(panel, "$.version").intValue();
    }

    // ------------------------------------------------------------------ zonas

    @Test @Order(1)
    void loginDevuelvePerfilYZonasYLasZonasSePrecargan() throws Exception {
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"zona-oviedo\",\"password\":\"clave-zona\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.perfil").value("COORDINADOR_ZONA"))
                .andExpect(jsonPath("$.coordinacion").value(true))
                .andExpect(jsonPath("$.zonas.length()").value(1))
                .andExpect(jsonPath("$.zonas[0].nombre").value("Oviedo"))
                .andExpect(jsonPath("$.zonas[0].id").isNumber());
        mvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"usuario\":\"coordinacion\",\"password\":\"cambiar-esto\"}"))
                .andExpect(jsonPath("$.perfil").value("COORDINACION"))
                .andExpect(jsonPath("$.zonas.length()").value(0));

        String c = central();
        String lista = leer("/coordinacion/zonas", c);
        assertEquals(18, JsonPath.<List<Object>>read(lista, "$").size());
        assertEquals(List.of("JEZ-%02d".formatted(1)), List.of(JsonPath.<String>read(lista, "$[0].codigo")));
        assertEquals("Oviedo", primero(lista, "$[?(@.codigo=='JEZ-10')].concejos[0].nombre"));
        assertEquals("zona-oviedo", primero(lista, "$[?(@.codigo=='JEZ-10')].coordinadores[0].usuario"));
        assertEquals(List.of(1), leerJson(lista, "$[?(@.codigo=='JEZ-10')].mesas"));
        assertEquals(List.of(1), leerJson(lista, "$[?(@.codigo=='JEZ-08')].mesas"));
        assertEquals(List.of(0), leerJson(lista, "$[?(@.codigo=='JEZ-01')].mesas"));

        // El coordinador de zona solo ve la suya
        String z = leer("/coordinacion/zonas", zonaOviedo());
        assertEquals(1, JsonPath.<List<Object>>read(z, "$").size());
        assertEquals("JEZ-10", JsonPath.read(z, "$[0].codigo"));

        mvc.perform(get("/coordinacion/zonas").header("Authorization", login("ana", "clave-ana")))
                .andExpect(status().isForbidden());
    }

    @Test @Order(2)
    void soloCentralEditaZonas() throws Exception {
        String zona = zonaOviedo();
        long jez10 = zonas.findByCodigo("JEZ-10").orElseThrow().getId();
        enviar("/coordinacion/zonas", zona, "{\"codigo\":\"X\",\"nombre\":\"X\"}").andExpect(status().isForbidden());
        poner("/coordinacion/zonas/" + jez10, zona, "{\"nombre\":\"Otra\"}").andExpect(status().isForbidden());
        poner("/coordinacion/zonas/" + jez10 + "/concejos", zona, "{\"concejos\":[]}").andExpect(status().isForbidden());
        mvc.perform(delete("/coordinacion/zonas/" + jez10).header("Authorization", zona)).andExpect(status().isForbidden());
        enviar("/coordinacion/zonas/restablecer", zona, null).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errores[0]").value("Solo coordinación central puede hacer esto."));
    }

    @Test @Order(3)
    void centralCreaRenombraMueveBorraYRestablece() throws Exception {
        String c = central();
        // Crear
        String creada = enviar("/coordinacion/zonas", c, "{\"codigo\":\"EXTRA-1\",\"nombre\":\"Zona extra\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.codigo").value("EXTRA-1"))
                .andExpect(jsonPath("$.concejos.length()").value(0)).andReturn().getResponse().getContentAsString();
        int extra = JsonPath.read(creada, "$.id");
        enviar("/coordinacion/zonas", c, "{\"codigo\":\"EXTRA-1\",\"nombre\":\"Otro nombre\"}").andExpect(status().isConflict());
        enviar("/coordinacion/zonas", c, "{\"codigo\":\"EXTRA-2\",\"nombre\":\"Zona extra\"}").andExpect(status().isConflict());
        enviar("/coordinacion/zonas", c, "{\"codigo\":\"con espacios\",\"nombre\":\"Nueva\"}").andExpect(status().isBadRequest());

        // Renombrar
        poner("/coordinacion/zonas/" + extra, c, "{\"nombre\":\"Zona extra renombrada\",\"orden\":99}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.nombre").value("Zona extra renombrada"))
                .andExpect(jsonPath("$.orden").value(99));
        poner("/coordinacion/zonas/" + extra, c, "{\"nombre\":\"Oviedo\"}").andExpect(status().isConflict());
        poner("/coordinacion/zonas/999999", c, "{\"nombre\":\"Nada\"}").andExpect(status().isNotFound());

        // Mover Gijón a la zona extra
        String lista = leer("/coordinacion/zonas", c);
        int gijon = ((List<Integer>) leerJson(lista, "$[?(@.codigo=='JEZ-08')].concejos[0].id")).get(0);
        poner("/coordinacion/zonas/" + extra + "/concejos", c, "{\"concejos\":[" + gijon + "]}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.concejos[0].nombre").value("Gijón"))
                .andExpect(jsonPath("$.mesas").value(1));
        lista = leer("/coordinacion/zonas", c);
        assertEquals(0, ((List<?>) leerJson(lista, "$[?(@.codigo=='JEZ-08')].concejos[*]")).size(), "sale de la anterior");
        poner("/coordinacion/zonas/" + extra + "/concejos", c, "{\"concejos\":[987654]}").andExpect(status().isNotFound());

        // Con concejos no se puede borrar
        mvc.perform(delete("/coordinacion/zonas/" + extra).header("Authorization", c)).andExpect(status().isConflict());

        // El panel ve el cambio (la zona extra trae su mesa)
        String panel = leer("/coordinacion/panel", c);
        assertEquals(List.of(1), leerJson(panel, "$.zonas[?(@.codigo=='EXTRA-1')].mesas"));
        assertEquals(List.of(0), leerJson(panel, "$.zonas[?(@.codigo=='JEZ-08')].mesas"));

        // Restablecer: Gijón vuelve a su Junta; la zona extra sigue existiendo, vacía
        String r = enviar("/coordinacion/zonas/restablecer", c, null).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertEquals(19, JsonPath.<List<Object>>read(r, "$").size());
        assertEquals("Gijón", ((List<String>) leerJson(r, "$[?(@.codigo=='JEZ-08')].concejos[0].nombre")).get(0));
        assertEquals(0, ((List<?>) leerJson(r, "$[?(@.codigo=='EXTRA-1')].concejos[*]")).size());

        // Vacía: se borra
        mvc.perform(delete("/coordinacion/zonas/" + extra).header("Authorization", c)).andExpect(status().isNoContent());
        mvc.perform(delete("/coordinacion/zonas/" + extra).header("Authorization", c)).andExpect(status().isNotFound());
        assertEquals(18, zonas.count());
    }

    @Test @Order(4)
    void restablecerRecuperaNombresEditados() throws Exception {
        String c = central();
        long jez10 = zonas.findByCodigo("JEZ-10").orElseThrow().getId();
        poner("/coordinacion/zonas/" + jez10, c, "{\"nombre\":\"Oviedo (editada)\"}").andExpect(status().isOk());
        // El coordinador de la zona sigue viéndola con su nombre nuevo
        assertEquals("Oviedo (editada)", JsonPath.read(leer("/coordinacion/zonas", zonaOviedo()), "$[0].nombre"));
        enviar("/coordinacion/zonas/restablecer", c, null).andExpect(status().isOk());
        assertEquals("Oviedo", zonas.findByCodigo("JEZ-10").orElseThrow().getNombre());
    }

    // ------------------------------------------------------------------ ámbito

    @Test @Order(10)
    void coordinadorDeZonaNoVeNiGestionaUsuariosAjenos() throws Exception {
        String c = central();
        String z = zonaOviedo();
        long luis = idUsuario("luis");
        long ana = idUsuario("ana");
        long pedro = idUsuario("pedro");

        String lista = leer("/coordinacion/usuarios?size=200", z);
        List<String> nombres = JsonPath.read(lista, "$.contenido[*].usuario");
        assertTrue(nombres.contains("ana"));
        assertTrue(nombres.contains("pedro"), "apoderado con un concejo de su zona");
        assertFalse(nombres.contains("luis"));
        assertFalse(nombres.contains("coordinacion"));
        assertFalse(nombres.contains("zona-oviedo"), "los coordinadores solo los ve central");
        assertEquals(0, JsonPath.<Integer>read(leer("/coordinacion/usuarios?perfil=COORDINACION", z), "$.total"));
        assertEquals(0, JsonPath.<Integer>read(leer("/coordinacion/usuarios?perfil=COORDINADOR_ZONA", z), "$.total"));
        mvc.perform(get("/coordinacion/usuarios?concejo=33024").header("Authorization", z))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errores[0]").value("Fuera de tu zona"));
        // Central sí los ve, incluido el coordinador de zona
        List<String> todos = JsonPath.read(leer("/coordinacion/usuarios?size=200", c), "$.contenido[*].usuario");
        assertTrue(todos.contains("luis") && todos.contains("zona-oviedo"));

        mvc.perform(get("/coordinacion/usuarios/" + luis).header("Authorization", z))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errores[0]").value("Fuera de tu zona"));
        mvc.perform(get("/coordinacion/usuarios/" + ana).header("Authorization", z)).andExpect(status().isOk());
        poner("/coordinacion/usuarios/" + luis, z, "{\"nombre\":\"Luis\",\"activo\":false}").andExpect(status().isForbidden());
        enviar("/coordinacion/usuarios/" + luis + "/reenviar-password", z, null).andExpect(status().isForbidden());
        poner("/coordinacion/usuarios/" + ana + "/mesa", z, "{\"mesa\":\"" + GIJON + "\"}").andExpect(status().isForbidden());
        // pedro tiene concejos de dos zonas: solo lo puede tocar central
        poner("/coordinacion/usuarios/" + pedro, z, "{\"nombre\":\"Pedro\",\"activo\":true}").andExpect(status().isForbidden());
        // Un coordinador de zona no gestiona coordinadores
        mvc.perform(get("/coordinacion/usuarios/" + idUsuario("zona-oviedo")).header("Authorization", z))
                .andExpect(status().isForbidden());
        enviar("/coordinacion/usuarios", z, "{\"usuario\":\"otra-zona\",\"perfil\":\"COORDINADOR_ZONA\",\"nombre\":\"X\"}")
                .andExpect(status().isForbidden());
        poner("/coordinacion/usuarios/" + idUsuario("zona-oviedo") + "/zonas", z, "{\"zonas\":[]}").andExpect(status().isForbidden());

        // Sí da de alta un interventor y lo coloca en su zona, no fuera
        String creado = enviar("/coordinacion/usuarios", z,
                "{\"usuario\":\"nuevo.oviedo\",\"perfil\":\"INTERVENTOR\",\"nombre\":\"Nuevo\"}")
                .andExpect(status().isCreated()).andExpect(jsonPath("$.passwordTemporal").isString())
                .andReturn().getResponse().getContentAsString();
        int nuevo = JsonPath.read(creado, "$.usuario.id");
        poner("/coordinacion/usuarios/" + nuevo + "/mesa", z, "{\"mesa\":\"" + GIJON + "\"}").andExpect(status().isForbidden());
        poner("/coordinacion/usuarios/" + nuevo + "/mesa", z, "{\"mesa\":\"" + OVIEDO + "\"}").andExpect(status().isOk());
        enviar("/coordinacion/usuarios/" + nuevo + "/reenviar-password", z, null).andExpect(status().isOk());
        poner("/coordinacion/usuarios/" + nuevo, z, "{\"nombre\":\"Nuevo\",\"activo\":false}").andExpect(status().isOk());

        // Mesas y concejos
        String mesas = leer("/coordinacion/mesas", z);
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(mesas, "$[*].codigo"));
        mvc.perform(get("/coordinacion/mesas?concejo=33024").header("Authorization", z)).andExpect(status().isForbidden());
        assertEquals(List.of("Oviedo"), JsonPath.<List<String>>read(leer("/coordinacion/concejos", z), "$[*].nombre"));
        assertEquals(3, JsonPath.<List<Object>>read(leer("/coordinacion/mesas", c), "$").size());
    }

    @Test @Order(11)
    void pendientesYResultadosPorAmbito() throws Exception {
        String c = central();
        String z = zonaOviedo();
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(leer("/coordinacion/mesas-pendientes?tipo=ESCRUTINIO", z), "$[*].codigo"));
        assertEquals(3, JsonPath.<List<Object>>read(leer("/coordinacion/mesas-pendientes?tipo=ESCRUTINIO", c), "$").size());
        mvc.perform(get("/coordinacion/mesas-pendientes?tipo=NO_EXISTE").header("Authorization", c)).andExpect(status().isBadRequest());
        // El resultado de toda Asturias es solo de central
        mvc.perform(get("/resultados").header("Authorization", z)).andExpect(status().isForbidden());
        mvc.perform(get("/resultados").header("Authorization", c)).andExpect(status().isOk());
    }

    @Test @Order(12)
    void coordinadorDeZonaEditaSoloSuZonaYBloqueaAlInterventor() throws Exception {
        String z = zonaOviedo();
        String ana = login("ana", "clave-ana");
        // Fuera de su zona: 403 antes de publicar nada
        enviar("/envios", z, ApiIntegracionTest.participacion(UUID.randomUUID(), GIJON, "PARTICIPACION_12", 100))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errores[0]").value("Fuera de tu zona"));
        // En su zona: se guarda y queda fijado como dato de coordinación
        UUID uuid = UUID.randomUUID();
        enviar("/envios", z, ApiIntegracionTest.participacion(uuid, OVIEDO, "PARTICIPACION_12", 111)).andExpect(status().isAccepted());
        esperarEstado(z, uuid, "GUARDADO");
        enviar("/envios", ana, ApiIntegracionTest.participacion(UUID.randomUUID(), OVIEDO, "PARTICIPACION_12", 50))
                .andExpect(status().isConflict());
        Map<String, Object> mesa = mesaDelPanel(leer("/coordinacion/panel", central()), OVIEDO);
        assertEquals(111, mesa.get("p12"));
        assertEquals(List.of("PARTICIPACION_12"), mesa.get("fijadosPorCoordinacion"));
    }

    @Test @Order(13)
    void panelFiltradoPorZonaSinResultados() throws Exception {
        String c = central();
        String z = zonaOviedo();
        String pz = leer("/coordinacion/panel", z);
        assertEquals("COORDINADOR_ZONA", JsonPath.read(pz, "$.perfil"));
        assertNull(JsonPath.read(pz, "$.resultados"));
        assertEquals(1, JsonPath.<Integer>read(pz, "$.asturias.mesas"));
        assertEquals(1, JsonPath.<List<Object>>read(pz, "$.circunscripciones").size());
        assertEquals(List.of("Oviedo"), JsonPath.<List<String>>read(pz, "$.circunscripciones[0].concejos[*].nombre"));
        assertEquals(1, JsonPath.<List<Object>>read(pz, "$.zonas").size());
        assertEquals("JEZ-10", JsonPath.read(pz, "$.zonas[0].codigo"));
        assertNull(JsonPath.read(pz, "$.circunscripciones[0].reparto"));
        mvc.perform(get("/coordinacion/panel").header("Authorization", z))
                .andExpect(jsonPath("$.asturias.escanos").doesNotExist());
        // Sus mesas llevan los campos nuevos; la ajena no sale
        Map<String, Object> mesa = mesaDelPanel(pz, OVIEDO);
        assertTrue(mesa.containsKey("constitucion") && mesa.containsKey("cobertura") && mesa.containsKey("motivo")
                && mesa.containsKey("incidenciasAbiertas"));
        assertEquals(0, JsonPath.<List<Object>>read(pz, "$.circunscripciones[*].concejos[*].mesas[?(@.codigo=='" + GIJON + "')]").size());

        String pc = leer("/coordinacion/panel", c);
        assertEquals("COORDINACION", JsonPath.read(pc, "$.perfil"));
        assertNotNull(JsonPath.read(pc, "$.resultados.escanos"));
        assertNotNull(JsonPath.read(pc, "$.asturias.escanos"));
        assertEquals(3, JsonPath.<Integer>read(pc, "$.asturias.mesas"));
        assertEquals(3, JsonPath.<List<Object>>read(pc, "$.circunscripciones").size());
        assertEquals(18, JsonPath.<List<Object>>read(pc, "$.zonas").size());
        assertNotNull(JsonPath.read(pc, "$.circunscripciones[0].reparto"));

        // El ámbito sale de la base de datos: central le añade la zona de Gijón y el panel lo refleja al momento
        long zonaOv = idUsuario("zona-oviedo");
        long jez08 = zonas.findByCodigo("JEZ-08").orElseThrow().getId();
        long jez10 = zonas.findByCodigo("JEZ-10").orElseThrow().getId();
        poner("/coordinacion/usuarios/" + zonaOv + "/zonas", c, "{\"zonas\":[" + jez10 + "," + jez08 + "]}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.zonas.length()").value(2));
        String dos = leer("/coordinacion/panel", z);
        assertEquals(2, JsonPath.<Integer>read(dos, "$.asturias.mesas"));
        assertEquals(2, JsonPath.<List<Object>>read(dos, "$.zonas").size());
        assertEquals(2, JsonPath.<List<Object>>read(leer("/coordinacion/zonas", z), "$").size());
        poner("/coordinacion/usuarios/" + zonaOv + "/zonas", c, "{\"zonas\":[" + jez10 + "]}").andExpect(status().isOk());
        assertEquals(1, JsonPath.<Integer>read(leer("/coordinacion/panel", z), "$.asturias.mesas"));
        // Solo a coordinadores de zona y con zonas que existan
        poner("/coordinacion/usuarios/" + idUsuario("ana") + "/zonas", c, "{\"zonas\":[" + jez10 + "]}")
                .andExpect(status().isUnprocessableContent());
        poner("/coordinacion/usuarios/" + zonaOv + "/zonas", c, "{\"zonas\":[424242]}").andExpect(status().isNotFound());
    }

    @Test @Order(14)
    void unCoordinadorDeZonaSinZonasNoVeNada() throws Exception {
        String c = central();
        String creado = enviar("/coordinacion/usuarios", c,
                "{\"usuario\":\"zona-vacia\",\"perfil\":\"COORDINADOR_ZONA\",\"nombre\":\"Sin zonas\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String clave = JsonPath.read(creado, "$.passwordTemporal");
        // Con la clave temporal el token es restringido: se cambia y se vuelve a entrar
        String restringido = login("zona-vacia", clave);
        enviar("/auth/cambiar-password", restringido, "{\"actual\":\"" + clave + "\",\"nueva\":\"nueva-clave-1\"}")
                .andExpect(status().isNoContent());
        String z = login("zona-vacia", "nueva-clave-1");
        String p = leer("/coordinacion/panel", z);
        assertEquals(0, JsonPath.<Integer>read(p, "$.asturias.mesas"));
        assertEquals(0, JsonPath.<List<Object>>read(p, "$.circunscripciones").size());
        assertEquals(0, JsonPath.<List<Object>>read(leer("/coordinacion/mesas", z), "$").size());
        assertEquals(0, JsonPath.<List<Object>>read(leer("/coordinacion/zonas", z), "$").size());
    }

    // ------------------------------------------------------------------ constitución

    @Test @Order(20)
    void constitucionCreaReintentaYConflictos() throws Exception {
        String c = central();
        String ana = login("ana", "clave-ana");
        String luis = login("luis", "clave-luis");
        assertTrue(JsonPath.<List<String>>read(leer("/coordinacion/mesas-pendientes?tipo=CONSTITUCION", c), "$[*].codigo").contains(OVIEDO));
        int versionAntes = version(leer("/coordinacion/panel", c));

        UUID u1 = UUID.randomUUID();
        String cuerpo = constitucion(u1, OVIEDO, true, "08:20", "Sin incidencias");
        enviar("/constitucion", ana, cuerpo).andExpect(status().isCreated())
                .andExpect(jsonPath("$.uuidCliente").value(u1.toString()))
                .andExpect(jsonPath("$.mesa").value(OVIEDO)).andExpect(jsonPath("$.constituida").value(true))
                .andExpect(jsonPath("$.hora").value("08:20")).andExpect(jsonPath("$.deCoordinacion").value(false));
        // Reintento: 200 sin duplicar
        enviar("/constitucion", ana, cuerpo).andExpect(status().isOk());
        // Mismo uuid con otros datos: 409
        enviar("/constitucion", ana, constitucion(u1, OVIEDO, true, "08:30", "Sin incidencias")).andExpect(status().isConflict());
        enviar("/constitucion", ana, constitucion(u1, OVIEDO, false, null, null)).andExpect(status().isConflict());
        // Validaciones
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), OVIEDO, true, null, null)).andExpect(status().isBadRequest());
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), OVIEDO, true, "25:99", null)).andExpect(status().isBadRequest());
        enviar("/constitucion", ana, "{\"mesa\":\"" + OVIEDO + "\",\"constituida\":true,\"hora\":\"08:00\"}").andExpect(status().isBadRequest());
        // Permisos y mesa inexistente
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), GIJON, true, "08:00", null)).andExpect(status().isForbidden());
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), "NO-EXISTE", true, "08:00", null)).andExpect(status().isNotFound());

        // /mis-mesas: la constitución vigente (y null donde no hay)
        String mm = leer("/mis-mesas", ana);
        assertEquals(true, JsonPath.read(mm, "$.mesas[0].constitucion.constituida"));
        assertEquals("08:20", JsonPath.read(mm, "$.mesas[0].constitucion.hora"));
        assertEquals("Sin incidencias", JsonPath.read(mm, "$.mesas[0].constitucion.observaciones"));
        assertEquals(false, JsonPath.read(mm, "$.mesas[0].constitucion.deCoordinacion"));
        assertNull(JsonPath.read(leer("/mis-mesas", luis), "$.mesas[0].constitucion"));

        // Panel: estado por mesa, totales y versión
        String panel = leer("/coordinacion/panel", c);
        assertEquals("CONSTITUIDA", mesaDelPanel(panel, OVIEDO).get("constitucion"));
        assertEquals("SIN_DATO", mesaDelPanel(panel, GIJON).get("constitucion"));
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.constitucion.constituidas"));
        assertEquals(0, JsonPath.<Integer>read(panel, "$.asturias.constitucion.noConstituidas"));
        assertEquals(2, JsonPath.<Integer>read(panel, "$.asturias.constitucion.sinDato"));
        assertEquals(1, n(panel, "$.zonas[?(@.codigo=='JEZ-10')].constitucion.constituidas"));
        assertEquals(1, n(panel, "$.circunscripciones[0].concejos[?(@.nombre=='Oviedo')].constitucion.constituidas"));
        assertTrue(version(panel) > versionAntes, "una constitución nueva sube la versión del panel");
        assertFalse(JsonPath.<List<String>>read(leer("/coordinacion/mesas-pendientes?tipo=CONSTITUCION", c), "$[*].codigo").contains(OVIEDO));
        assertTrue(JsonPath.<List<String>>read(leer("/coordinacion/mesas-pendientes?tipo=CONSTITUCION", c), "$[*].codigo").contains(GIJON));
        // Reintentar no cambia la versión
        enviar("/constitucion", ana, cuerpo).andExpect(status().isOk());
        assertEquals(version(panel), version(leer("/coordinacion/panel", c)));

        // Una corrección posterior es una constitución nueva: vale la última
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), OVIEDO, false, null, "No se constituyó")).andExpect(status().isCreated());
        assertEquals("NO_CONSTITUIDA", mesaDelPanel(leer("/coordinacion/panel", c), OVIEDO).get("constitucion"));
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), OVIEDO, true, "09:05", null)).andExpect(status().isCreated());
    }

    @Test @Order(21)
    void constitucionDeCoordinacionBloqueaAlInterventorYRespetaLaZona() throws Exception {
        String z = zonaOviedo();
        String ana = login("ana", "clave-ana");
        enviar("/constitucion", z, constitucion(UUID.randomUUID(), GIJON, true, "08:00", null)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errores[0]").value("Fuera de tu zona"));
        enviar("/constitucion", z, constitucion(UUID.randomUUID(), OVIEDO, true, "08:45", "Confirmada por teléfono"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.deCoordinacion").value(true));
        // A partir de aquí el interventor ya no puede cambiarla
        enviar("/constitucion", ana, constitucion(UUID.randomUUID(), OVIEDO, false, null, null))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errores[0]").value("Este dato lo ha introducido coordinación y ya no se puede modificar desde la app."));
        String mm = leer("/mis-mesas", ana);
        assertEquals(true, JsonPath.read(mm, "$.mesas[0].constitucion.deCoordinacion"));
        assertEquals("08:45", JsonPath.read(mm, "$.mesas[0].constitucion.hora"));
        // Coordinación puede volver a corregir
        enviar("/constitucion", z, constitucion(UUID.randomUUID(), OVIEDO, true, "08:50", null)).andExpect(status().isCreated());
    }

    // ------------------------------------------------------------------ incidencias

    @Test @Order(30)
    void incidenciaSeCreaEsIdempotenteYValida() throws Exception {
        String c = central();
        String ana = login("ana", "clave-ana");
        int versionAntes = version(leer("/coordinacion/panel", c));
        UUID u = UUID.randomUUID();
        String cuerpo = incidencia(u, OVIEDO, "FALTA_MIEMBROS_MESA", "MEDIA", "Falta el vocal segundo");
        enviar("/incidencias", ana, cuerpo).andExpect(status().isCreated())
                .andExpect(jsonPath("$.uuidCliente").value(u.toString())).andExpect(jsonPath("$.estado").value("ABIERTA"))
                .andExpect(jsonPath("$.mesa").value(OVIEDO)).andExpect(jsonPath("$.categoria").value("FALTA_MIEMBROS_MESA"));
        enviar("/incidencias", ana, cuerpo).andExpect(status().isOk());
        enviar("/incidencias", ana, incidencia(u, OVIEDO, "FALTA_MIEMBROS_MESA", "ALTA", "Falta el vocal segundo")).andExpect(status().isConflict());
        enviar("/incidencias", ana, incidencia(u, OVIEDO, "FALTA_MIEMBROS_MESA", "MEDIA", "Otra descripción")).andExpect(status().isConflict());
        // Otro usuario con el mismo uuid: 409 (o 403 si no es su mesa)
        enviar("/incidencias", login("pedro", "clave-pedro"), cuerpo).andExpect(status().isConflict());

        // 422: categoría o gravedad no válidas, descripción vacía o demasiado larga
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "INVENTADA", "MEDIA", "x")).andExpect(status().isUnprocessableContent());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "OTRA", "GRAVISIMA", "x")).andExpect(status().isUnprocessableContent());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "OTRA", "BAJA", "   ")).andExpect(status().isUnprocessableContent());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "OTRA", "BAJA", null)).andExpect(status().isUnprocessableContent());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "OTRA", "BAJA", "x".repeat(1001))).andExpect(status().isUnprocessableContent());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), OVIEDO, "OTRA", "BAJA", "x".repeat(1000))).andExpect(status().isCreated());
        // 403, 404 y 400
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), GIJON, "OTRA", "BAJA", "x")).andExpect(status().isForbidden());
        enviar("/incidencias", ana, incidencia(UUID.randomUUID(), "NO-EXISTE", "OTRA", "BAJA", "x")).andExpect(status().isNotFound());
        enviar("/incidencias", ana, "{\"mesa\":\"" + OVIEDO + "\",\"descripcion\":\"x\"}").andExpect(status().isBadRequest());

        // El panel cuenta abiertas por mesa y por estado/gravedad y la versión sube
        String panel = leer("/coordinacion/panel", c);
        assertEquals(2, mesaDelPanel(panel, OVIEDO).get("incidenciasAbiertas"));
        assertEquals(2, JsonPath.<Integer>read(panel, "$.asturias.incidencias.abiertas"));
        assertEquals(2, JsonPath.<Integer>read(panel, "$.asturias.incidencias.porEstado.ABIERTA"));
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.incidencias.porGravedad.MEDIA"));
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.incidencias.porGravedad.BAJA"));
        assertEquals(0, JsonPath.<Integer>read(panel, "$.asturias.incidencias.abiertasAltas"));
        assertEquals(2, n(panel, "$.zonas[?(@.codigo=='JEZ-10')].incidencias.abiertas"));
        assertEquals(0, n(panel, "$.zonas[?(@.codigo=='JEZ-08')].incidencias.abiertas"));
        assertTrue(version(panel) > versionAntes);
        enviar("/incidencias", ana, cuerpo).andExpect(status().isOk());
        assertEquals(version(panel), version(leer("/coordinacion/panel", c)), "un reintento no cambia la versión");
    }

    @Test @Order(31)
    void coordinacionGestionaLasIncidenciasYElInterventorVeLaRespuesta() throws Exception {
        String c = central();
        String z = zonaOviedo();
        String ana = login("ana", "clave-ana");
        String luis = login("luis", "clave-luis");
        UUID uGijon = UUID.randomUUID();
        enviar("/incidencias", luis, incidencia(uGijon, GIJON, "ALTERCADO", "ALTA", "Discusión en la puerta")).andExpect(status().isCreated());

        // La zona de Oviedo solo ve las suyas; central, todas, con las altas primero
        String suyas = leer("/coordinacion/incidencias", z);
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(suyas, "$[*].mesa").stream().distinct().toList());
        String todas = leer("/coordinacion/incidencias", c);
        assertEquals(GIJON, JsonPath.read(todas, "$[0].mesa"), "abiertas primero y, dentro, la de gravedad alta");
        assertEquals("ALTA", JsonPath.read(todas, "$[0].gravedad"));
        assertEquals("Gijón", JsonPath.read(todas, "$[0].concejo"));
        assertEquals("Luis", JsonPath.read(todas, "$[0].nombre"));
        assertEquals("600000002", JsonPath.read(todas, "$[0].telefono"));
        assertEquals("JEZ-08", zonas.findById(((Number) JsonPath.read(todas, "$[0].zonaId")).longValue()).orElseThrow().getCodigo());
        assertEquals(1, JsonPath.<List<Object>>read(todas, "$[0].historial").size());
        assertEquals(0, JsonPath.<Integer>read(todas, "$[0].fotos"));

        // Filtros
        assertEquals(1, JsonPath.<List<Object>>read(leer("/coordinacion/incidencias?gravedad=ALTA", c), "$").size());
        assertEquals(List.of(GIJON), JsonPath.<List<String>>read(leer("/coordinacion/incidencias?mesa=" + GIJON, c), "$[*].mesa"));
        assertEquals(List.of(GIJON), JsonPath.<List<String>>read(leer("/coordinacion/incidencias?concejo=33024", c), "$[*].mesa"));
        long jez08 = zonas.findByCodigo("JEZ-08").orElseThrow().getId();
        assertEquals(List.of(GIJON), JsonPath.<List<String>>read(leer("/coordinacion/incidencias?zona=" + jez08, c), "$[*].mesa"));
        mvc.perform(get("/coordinacion/incidencias?zona=" + jez08).header("Authorization", z)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/incidencias?concejo=33024").header("Authorization", z)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/incidencias?estado=NADA").header("Authorization", c)).andExpect(status().isUnprocessableContent());

        // Cambio de estado con nota
        int idOviedo = JsonPath.<List<Integer>>read(suyas, "$[?(@.descripcion=='Falta el vocal segundo')].id").get(0);
        int idGijon = JsonPath.<List<Integer>>read(todas, "$[?(@.uuidCliente=='" + uGijon + "')].id").get(0);
        int versionAntes = version(leer("/coordinacion/panel", c));
        poner("/coordinacion/incidencias/" + idOviedo, z, "{\"estado\":\"EN_GESTION\",\"nota\":\"Enviamos un suplente\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("EN_GESTION"))
                .andExpect(jsonPath("$.historial.length()").value(2))
                .andExpect(jsonPath("$.historial[1].nota").value("Enviamos un suplente"))
                .andExpect(jsonPath("$.historial[1].usuario").value("zona-oviedo"));
        assertTrue(version(leer("/coordinacion/panel", c)) > versionAntes, "un cambio de incidencia sube la versión");
        // Fuera de su zona: 403
        poner("/coordinacion/incidencias/" + idGijon, z, "{\"estado\":\"RESUELTA\"}").andExpect(status().isForbidden());
        poner("/coordinacion/incidencias/987654", z, "{\"estado\":\"RESUELTA\"}").andExpect(status().isNotFound());
        poner("/coordinacion/incidencias/" + idOviedo, z, "{\"estado\":\"CERRADA\"}").andExpect(status().isUnprocessableContent());
        // Sin ningún cambio no se guarda nada
        poner("/coordinacion/incidencias/" + idOviedo, z, "{\"estado\":\"EN_GESTION\"}").andExpect(status().isUnprocessableContent());
        poner("/coordinacion/incidencias/" + idOviedo, z, "{\"estado\":\"EN_GESTION\",\"nota\":\"" + "n".repeat(501) + "\"}")
                .andExpect(status().isBadRequest());

        // El interventor ve el estado y la última nota de coordinación
        String mias = leer("/mis-incidencias", ana);
        assertEquals("EN_GESTION", JsonPath.<List<String>>read(mias, "$[?(@.descripcion=='Falta el vocal segundo')].estado").get(0));
        assertEquals("Enviamos un suplente", JsonPath.<List<String>>read(mias, "$[?(@.descripcion=='Falta el vocal segundo')].nota").get(0));
        assertNull(JsonPath.<Object>read(leer("/mis-incidencias", luis), "$[0].nota"));
        assertEquals(1, JsonPath.<List<Object>>read(leer("/mis-incidencias", luis), "$").size(), "solo las suyas");

        // Resolver y reabrir
        poner("/coordinacion/incidencias/" + idOviedo, z, "{\"estado\":\"RESUELTA\",\"nota\":\"Suplente en la mesa\"}").andExpect(status().isOk());
        String panel = leer("/coordinacion/panel", c);
        assertEquals(1, mesaDelPanel(panel, OVIEDO).get("incidenciasAbiertas"), "la resuelta ya no cuenta como abierta");
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.incidencias.porEstado.RESUELTA"));
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.incidencias.abiertasAltas"));
        assertEquals(1, n(panel, "$.circunscripciones[0].concejos[?(@.nombre=='Gijón')].incidencias.abiertasAltas"));
        poner("/coordinacion/incidencias/" + idOviedo, c, "{\"estado\":\"ABIERTA\",\"nota\":\"Se ha vuelto a ir\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ABIERTA"));
        assertEquals("Se ha vuelto a ir",
                JsonPath.<List<String>>read(leer("/mis-incidencias", ana), "$[?(@.descripcion=='Falta el vocal segundo')].nota").get(0));
        // Solo coordinación gestiona
        poner("/coordinacion/incidencias/" + idOviedo, ana, "{\"estado\":\"RESUELTA\"}").andExpect(status().isForbidden());
    }

    // ------------------------------------------------------------------ participación comparada

    @Test @Order(40)
    void comparativaUsaLosMismosConcejosQueHanInformado() throws Exception {
        String c = central();
        String z = zonaOviedo();
        // Referencia propia: Valdés (censo 2000, 14 h 800 = 40 %, 18 h 1200 = 60 %); Gijón y Oviedo con valores
        // que falsearían el resultado si se contaran sin tener mesas informadas.
        referencias.deleteAll();
        Concejo valdes = concejos.findByIne("33076").orElseThrow();
        Concejo gijon = concejos.findByIne("33024").orElseThrow();
        Concejo oviedo = concejos.findByIne("33044").orElseThrow();
        referencias.saveAll(List.of(
                new ParticipacionReferencia("Autonómicas 2023", valdes, "14", 2000, 800),
                new ParticipacionReferencia("Autonómicas 2023", valdes, "18", 2000, 1200),
                new ParticipacionReferencia("Autonómicas 2023", valdes, "FINAL", 2000, 1400),
                new ParticipacionReferencia("Autonómicas 2023", gijon, "18", 1000, 100),
                new ParticipacionReferencia("Autonómicas 2023", oviedo, "18", 1000, 100)));

        // Valdés (censo 300) informa 150 a las 18 h: 50 % frente al 60 % de 2023 = -10 puntos
        UUID u = UUID.randomUUID();
        enviar("/envios", c, ApiIntegracionTest.participacion(u, VALDES, "PARTICIPACION_18", 150)).andExpect(status().isAccepted());
        esperarEstado(c, u, "GUARDADO");

        String panel = leer("/coordinacion/panel", c);
        assertEquals("Autonómicas 2023", JsonPath.read(panel, "$.asturias.comparativa.eleccion"));
        assertEquals(List.of("12", "14", "16", "18", "FINAL"), JsonPath.<List<String>>read(panel, "$.asturias.comparativa.horas[*].hora"));
        String h18 = "$.asturias.comparativa.horas[?(@.hora=='18')]";
        assertEquals(50.0, JsonPath.<List<Double>>read(panel, h18 + ".actual").get(0));
        assertEquals(60.0, JsonPath.<List<Double>>read(panel, h18 + ".referencia").get(0), "solo cuenta Valdés");
        assertEquals(-10.0, JsonPath.<List<Double>>read(panel, h18 + ".diferencia").get(0));
        assertEquals(1, JsonPath.<List<Integer>>read(panel, h18 + ".mesasInformadas").get(0));
        // Sin mesas informadas no hay porcentaje; sin referencia (12 y 16 h) tampoco
        String h14 = "$.asturias.comparativa.horas[?(@.hora=='14')]";
        assertNull(JsonPath.<List<Double>>read(panel, h14 + ".actual").get(0));
        assertNull(JsonPath.<List<Double>>read(panel, h14 + ".diferencia").get(0));
        assertEquals(0, JsonPath.<List<Integer>>read(panel, h14 + ".mesasInformadas").get(0));

        // Mismo cálculo en circunscripción, zona y concejo
        assertEquals(60.0, d(panel, "$.circunscripciones[?(@.nombre=='Occidental')].comparativa.horas[?(@.hora=='18')].referencia"));
        assertEquals(-10.0, d(panel, "$.zonas[?(@.codigo=='JEZ-17')].comparativa.horas[?(@.hora=='18')].diferencia"));
        assertEquals(50.0, d(panel, "$.circunscripciones[?(@.nombre=='Occidental')].concejos[?(@.nombre=='Valdés')].comparativa.horas[?(@.hora=='18')].actual"));
        // Oviedo no ha informado a las 18 h: aunque tenga referencia, no hay comparación
        assertNull(primero(panel, "$.zonas[?(@.codigo=='JEZ-10')].comparativa.horas[?(@.hora=='18')].actual"));

        // El coordinador de zona de Oviedo ve la comparativa de su ámbito (sin datos de Valdés)
        String pz = leer("/coordinacion/panel", z);
        assertNull(JsonPath.<List<Double>>read(pz, "$.asturias.comparativa.horas[?(@.hora=='18')].actual").get(0));
        assertEquals(0, JsonPath.<List<Integer>>read(pz, "$.asturias.comparativa.horas[?(@.hora=='18')].mesasInformadas").get(0));

        // Se suma a Oviedo (censo 500): 18 h 250 votantes en Oviedo (50 %) y Valdés (50 %): actual 50 %, referencia
        // ponderada (1200 + 100) / (2000 + 1000) = 43,33 %
        UUID u2 = UUID.randomUUID();
        enviar("/envios", c, ApiIntegracionTest.participacion(u2, OVIEDO, "PARTICIPACION_18", 250)).andExpect(status().isAccepted());
        esperarEstado(c, u2, "GUARDADO");
        String conOviedo = leer("/coordinacion/panel", c);
        assertEquals(50.0, JsonPath.<List<Double>>read(conOviedo, h18 + ".actual").get(0));
        assertEquals(43.33, JsonPath.<List<Double>>read(conOviedo, h18 + ".referencia").get(0));
        assertEquals(6.67, JsonPath.<List<Double>>read(conOviedo, h18 + ".diferencia").get(0));
        assertEquals(2, JsonPath.<List<Integer>>read(conOviedo, h18 + ".mesasInformadas").get(0));
    }

    @Test @Order(41)
    void cargadorDeReferenciaEsTolerante() {
        int antes = referencias.findAll().size();
        // Fichero propio de la prueba: ignora concejos desconocidos, horas no admitidas y filas mal formadas
        // (ine=33 es toda Asturias, sin concejo; la segunda fila de 33/18 está repetida y la de las 12 h no se admite)
        assertEquals(5, cargador.cargar(new ClassPathResource("referencia/participacion-test.csv"), "Prueba CSV"));
        assertEquals(antes + 5, referencias.findAll().size());
        var cargadas = referencias.todas().stream().filter(r -> r.getEleccion().equals("Prueba CSV")).toList();
        assertEquals(5, cargadas.size());
        var asturias = cargadas.stream().filter(r -> r.getConcejo() == null).toList();
        assertEquals(1, asturias.size());
        assertEquals("18", asturias.get(0).getHora());
        assertEquals(500, asturias.get(0).getVotantes(), "se queda la primera fila repetida");
        assertEquals(650, cargadas.stream().filter(r -> r.getHora().equals("FINAL")).findFirst().orElseThrow().getVotantes());
        // Volver a cargarlo no repite filas
        assertEquals(0, cargador.cargar(new ClassPathResource("referencia/participacion-test.csv"), "Prueba CSV"));
        // Un fichero que no existe no falla: simplemente no hay referencia
        assertEquals(0, cargador.cargar(new ClassPathResource("referencia/no-existe.csv"), "Nada"));
        referencias.deleteAll(cargadas);
    }

    @Test @Order(42)
    void referenciaDeAsturiasA14Y18SoloParaElBloqueAsturias() throws Exception {
        String c = central();
        String z = zonaOviedo();
        referencias.deleteAll();
        // Solo el dato global de Asturias (concejo nulo), como en el CSV real: 14 h 40 %, 18 h 60 %
        referencias.saveAll(List.of(
                new ParticipacionReferencia("Autonómicas 2023", null, "14", 1000, 400),
                new ParticipacionReferencia("Autonómicas 2023", null, "18", 1000, 600)));
        String h14 = "$.asturias.comparativa.horas[?(@.hora=='14')]";
        String h18 = "$.asturias.comparativa.horas[?(@.hora=='18')]";

        // A las 18 h ya hay Valdés (150 de 300) y Oviedo (250 de 500): 400 de 800 = 50 % frente al 60 % global
        String panel = leer("/coordinacion/panel", c);
        assertEquals(50.0, JsonPath.<List<Double>>read(panel, h18 + ".actual").get(0));
        assertEquals(60.0, JsonPath.<List<Double>>read(panel, h18 + ".referencia").get(0));
        assertEquals(-10.0, JsonPath.<List<Double>>read(panel, h18 + ".diferencia").get(0));
        // A las 14 h nadie ha informado todavía: no hay comparación
        assertNull(JsonPath.<List<Double>>read(panel, h14 + ".actual").get(0));
        assertNull(JsonPath.<List<Double>>read(panel, h14 + ".referencia").get(0));

        UUID u = UUID.randomUUID();
        enviar("/envios", c, ApiIntegracionTest.participacion(u, VALDES, "PARTICIPACION_14", 150)).andExpect(status().isAccepted());
        esperarEstado(c, u, "GUARDADO");
        panel = leer("/coordinacion/panel", c);
        assertEquals(50.0, JsonPath.<List<Double>>read(panel, h14 + ".actual").get(0));
        assertEquals(40.0, JsonPath.<List<Double>>read(panel, h14 + ".referencia").get(0));
        assertEquals(10.0, JsonPath.<List<Double>>read(panel, h14 + ".diferencia").get(0));

        // Circunscripción, zona y concejo no tienen referencia a esas horas
        assertNull(primero(panel, "$.circunscripciones[?(@.nombre=='Occidental')].comparativa.horas[?(@.hora=='14')].referencia"));
        assertEquals(50.0, d(panel, "$.zonas[?(@.codigo=='JEZ-17')].comparativa.horas[?(@.hora=='14')].actual"));
        assertNull(primero(panel, "$.zonas[?(@.codigo=='JEZ-17')].comparativa.horas[?(@.hora=='14')].referencia"));
        assertNull(primero(panel, "$.circunscripciones[?(@.nombre=='Occidental')].concejos[?(@.nombre=='Valdés')].comparativa.horas[?(@.hora=='18')].referencia"));
        // El bloque asturias del coordinador de zona tampoco usa la referencia global
        String pz = leer("/coordinacion/panel", z);
        assertNull(JsonPath.<List<Double>>read(pz, "$.asturias.comparativa.horas[?(@.hora=='18')].referencia").get(0));
    }

    @Test @Order(43)
    void elCsvRealTraeLaReferenciaDeAsturiasA14Y18() {
        // La base de la prueba solo tiene los 3 concejos demo: sus FINAL y las 2 filas de Asturias (el resto se ignora)
        assertEquals(5, cargador.cargar(new ClassPathResource("prueba/participacion-2023.csv"), "CSV real"));
        var cargadas = referencias.todas().stream().filter(r -> r.getEleccion().equals("CSV real")).toList();
        var asturias = cargadas.stream().filter(r -> r.getConcejo() == null).toList();
        assertEquals(List.of("14", "18"), asturias.stream().map(ParticipacionReferencia::getHora).sorted().toList());
        var a14 = asturias.stream().filter(r -> r.getHora().equals("14")).findFirst().orElseThrow();
        var a18 = asturias.stream().filter(r -> r.getHora().equals("18")).findFirst().orElseThrow();
        assertEquals(302_124, a14.getVotantes());
        assertEquals(Math.round(302_124 / 0.3616), a14.getCenso());
        assertEquals(422_762, a18.getVotantes());
        assertEquals(Math.round(422_762 / 0.5066), a18.getCenso());
        // Concejos: solo FINAL
        assertEquals(3, cargadas.stream().filter(r -> r.getConcejo() != null && r.getHora().equals("FINAL")).count());
        referencias.deleteAll(cargadas);
    }

    @Test @Order(44)
    void listaDeConcejosTraeIdYZona() throws Exception {
        String lista = leer("/coordinacion/concejos", central());
        Concejo oviedo = concejos.findByIne("33044").orElseThrow();
        assertEquals(oviedo.getId().intValue(), JsonPath.<List<Integer>>read(lista, "$[?(@.ine=='33044')].id").get(0));
        assertEquals(oviedo.getZona().getId().intValue(), JsonPath.<List<Integer>>read(lista, "$[?(@.ine=='33044')].zonaId").get(0));
    }

    // ------------------------------------------------------------------ cobertura

    @Test @Order(50)
    void semaforoDeCoberturaRojoAmbarYVerde() throws Exception {
        String c = central();
        String z = zonaOviedo();
        // Gijón: luis asignado y pedro apoderado. Valdés: nadie. Oviedo: constituida (verde).
        usuarios.registrarAcceso(idUsuario("luis"), null);

        List<Map<String, Object>> lista = JsonPath.read(leer("/coordinacion/cobertura", c), "$");
        assertEquals(List.of(VALDES, GIJON, OVIEDO), lista.stream().map(m -> (String) m.get("mesa")).toList(),
                "rojas primero, luego ámbar y verdes");
        assertEquals(List.of("ROJO", "AMBAR", "VERDE"), lista.stream().map(m -> (String) m.get("estado")).toList());
        assertEquals("Sin interventor ni apoderado", lista.get(0).get("motivo"));
        assertEquals("Interventor asignado que aún no ha entrado en la app", lista.get(1).get("motivo"));
        assertEquals("Mesa constituida", lista.get(2).get("motivo"));
        // Datos para llamar: interventor (nombre, teléfono, si ha entrado) y apoderados del concejo
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> deGijon = (List<Map<String, Object>>) lista.get(1).get("interventores");
        assertEquals("luis", deGijon.get(0).get("usuario"));
        assertEquals("600000002", deGijon.get(0).get("telefono"));
        assertEquals(false, deGijon.get(0).get("haEntrado"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> apoGijon = (List<Map<String, Object>>) lista.get(1).get("apoderados");
        assertEquals("pedro", apoGijon.get(0).get("usuario"));
        assertEquals("JEZ-08", lista.get(1).get("zona") == null ? null : zonas.findByNombre((String) lista.get(1).get("zona")).orElseThrow().getCodigo());

        // Filtros
        assertEquals(List.of(VALDES), JsonPath.<List<String>>read(leer("/coordinacion/cobertura?estado=ROJO", c), "$[*].mesa"));
        assertEquals(List.of(GIJON), JsonPath.<List<String>>read(leer("/coordinacion/cobertura?concejo=33024", c), "$[*].mesa"));
        mvc.perform(get("/coordinacion/cobertura?estado=AZUL").header("Authorization", c)).andExpect(status().isUnprocessableContent());
        // La zona de Oviedo solo ve lo suyo
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(leer("/coordinacion/cobertura", z), "$[*].mesa"));
        mvc.perform(get("/coordinacion/cobertura?concejo=33024").header("Authorization", z)).andExpect(status().isForbidden());
        long jez08 = zonas.findByCodigo("JEZ-08").orElseThrow().getId();
        mvc.perform(get("/coordinacion/cobertura?zona=" + jez08).header("Authorization", z)).andExpect(status().isForbidden());

        // Cuando luis entra en la app (login), Gijón pasa a verde, también en el panel
        String antes = leer("/coordinacion/panel", c);
        int versionAntes = version(antes);
        login("luis", "clave-luis");
        String panel = leer("/coordinacion/panel", c);
        assertEquals(versionAntes, version(panel), "un login no cambia la versión anunciada, pero sí recalcula la cobertura");
        assertEquals("VERDE", mesaDelPanel(panel, GIJON).get("cobertura"));
        assertEquals("Interventor en la app", mesaDelPanel(panel, GIJON).get("motivo"));
        assertEquals("ROJO", mesaDelPanel(panel, VALDES).get("cobertura"));
        assertEquals(1, JsonPath.<Integer>read(panel, "$.asturias.cobertura.rojo"));
        assertEquals(0, JsonPath.<Integer>read(panel, "$.asturias.cobertura.ambar"));
        assertEquals(2, JsonPath.<Integer>read(panel, "$.asturias.cobertura.verde"));
        assertEquals(1, n(panel, "$.zonas[?(@.codigo=='JEZ-17')].cobertura.rojo"));
        assertEquals(1, n(panel, "$.circunscripciones[?(@.nombre=='Occidental')].cobertura.rojo"));

        // Un apoderado en Valdés la deja en ámbar ("solo la cubre un apoderado")
        String creado = enviar("/coordinacion/usuarios", c, "{\"usuario\":\"apo.valdes\",\"perfil\":\"APODERADO\",\"nombre\":\"Apoderado Valdés\"}")
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int apo = JsonPath.read(creado, "$.usuario.id");
        poner("/coordinacion/usuarios/" + apo + "/concejos", c, "{\"concejos\":[\"33076\"]}").andExpect(status().isOk());
        lista = JsonPath.read(leer("/coordinacion/cobertura?concejo=33076", c), "$");
        assertEquals("AMBAR", lista.get(0).get("estado"));
        assertEquals("Solo la cubre un apoderado", lista.get(0).get("motivo"));
        assertEquals(0, JsonPath.<List<Object>>read(leer("/coordinacion/cobertura?estado=ROJO", c), "$").size());
        // Si deja de estar activo, vuelve a rojo
        poner("/coordinacion/usuarios/" + apo, c, "{\"nombre\":\"Apoderado Valdés\",\"activo\":false}").andExpect(status().isOk());
        assertEquals("ROJO", JsonPath.<List<String>>read(leer("/coordinacion/cobertura?concejo=33076", c), "$[*].estado").get(0));
    }

    // ------------------------------------------------------------------ documentos

    @Test @Order(60)
    void documentosDeTiposNuevosConLimitesYAmbito() throws Exception {
        String c = central();
        String z = zonaOviedo();
        String ana = login("ana", "clave-ana");
        String luis = login("luis", "clave-luis");

        // Acta de constitución
        UUID uc = UUID.randomUUID();
        subir(ana, "/actas", uc, OVIEDO, "CONSTITUCION", null, null).andExpect(status().isCreated())
                .andExpect(jsonPath("$.tipo").value("CONSTITUCION"));
        subir(ana, "/actas", uc, OVIEDO, "CONSTITUCION", null, null).andExpect(status().isOk());
        subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "NO_EXISTE", null, null).andExpect(status().isUnprocessableContent());
        for (int i = 0; i < 5; i++) subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "CONSTITUCION", null, null).andExpect(status().isCreated());
        subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "CONSTITUCION", null, null).andExpect(status().isUnprocessableContent());

        // Fotos de una incidencia: debe indicarse, ser del mismo usuario y de la misma mesa; 6 por incidencia
        UUID inc = UUID.randomUUID();
        enviar("/incidencias", ana, incidencia(inc, OVIEDO, "ALTERCADO", "ALTA", "Foto de prueba")).andExpect(status().isCreated());
        subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "INCIDENCIA", null, null).andExpect(status().isUnprocessableContent());
        subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "INCIDENCIA", UUID.randomUUID(), null).andExpect(status().isNotFound());
        subir(luis, "/actas", UUID.randomUUID(), GIJON, "INCIDENCIA", inc, null).andExpect(status().isUnprocessableContent());
        UUID ui = UUID.randomUUID();
        String foto = subir(ana, "/documentos", ui, OVIEDO, "INCIDENCIA", inc, null).andExpect(status().isCreated())
                .andExpect(jsonPath("$.incidencia").value(inc.toString())).andReturn().getResponse().getContentAsString();
        int idFotoOviedo = JsonPath.read(foto, "$.id");
        subir(ana, "/documentos", ui, OVIEDO, "INCIDENCIA", inc, null).andExpect(status().isOk());
        for (int i = 0; i < 5; i++) subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "INCIDENCIA", inc, null).andExpect(status().isCreated());
        subir(ana, "/actas", UUID.randomUUID(), OVIEDO, "INCIDENCIA", inc, null).andExpect(status().isUnprocessableContent());
        // El panel y la lista de incidencias cuentan las fotos
        assertEquals(6, JsonPath.<List<Integer>>read(leer("/coordinacion/incidencias?mesa=" + OVIEDO, c), "$[?(@.uuidCliente=='" + inc + "')].fotos").get(0));
        assertEquals(6, JsonPath.<List<Integer>>read(leer("/mis-incidencias", ana), "$[?(@.uuidCliente=='" + inc + "')].fotos").get(0));

        // Otros documentos: descripción opcional (hasta 200) y hasta 10 fotos
        subir(luis, "/actas", UUID.randomUUID(), GIJON, "OTRO", null, "Hoja de reclamaciones").andExpect(status().isCreated())
                .andExpect(jsonPath("$.descripcion").value("Hoja de reclamaciones"));
        subir(luis, "/actas", UUID.randomUUID(), GIJON, "OTRO", null, "d".repeat(201)).andExpect(status().isUnprocessableContent());
        for (int i = 0; i < 9; i++) subir(luis, "/actas", UUID.randomUUID(), GIJON, "OTRO", null, null).andExpect(status().isCreated());
        subir(luis, "/actas", UUID.randomUUID(), GIJON, "OTRO", null, null).andExpect(status().isUnprocessableContent());
        // Las actas siguen con su límite de 6
        for (int i = 0; i < 6; i++) subir(luis, "/actas", UUID.randomUUID(), GIJON, "ESCRUTINIO", null, null).andExpect(status().isCreated());
        subir(luis, "/actas", UUID.randomUUID(), GIJON, "ESCRUTINIO", null, null).andExpect(status().isUnprocessableContent());
        // Un coordinador de zona no sube a mesas ajenas
        subir(z, "/documentos", UUID.randomUUID(), GIJON, "OTRO", null, "x").andExpect(status().isForbidden());
        subir(z, "/documentos", UUID.randomUUID(), OVIEDO, "OTRO", null, "x").andExpect(status().isCreated());

        // El panel cuenta documentos por mesa y tipo
        Map<String, Object> actasOviedo = (Map<String, Object>) mesaDelPanel(leer("/coordinacion/panel", c), OVIEDO).get("actas");
        assertEquals(6, ((Number) actasOviedo.get("CONSTITUCION")).intValue());
        assertEquals(6, ((Number) actasOviedo.get("INCIDENCIA")).intValue());
        assertEquals(1, ((Number) actasOviedo.get("OTRO")).intValue());
        assertEquals(0, ((Number) actasOviedo.get("ESCRUTINIO")).intValue());
        // /mis-mesas de luis: sus documentos por tipo
        assertEquals(10, JsonPath.<Integer>read(leer("/mis-mesas", luis), "$.mesas[0].actas.OTRO"));
        assertEquals(6, JsonPath.<Integer>read(leer("/mis-mesas", luis), "$.mesas[0].actas.ESCRUTINIO"));

        // Listado de documentos: central ve todo, paginado y filtrable
        String todos = leer("/coordinacion/documentos?tamano=100", c);
        int total = JsonPath.read(todos, "$.total");
        assertEquals(6 + 6 + 1 + 10 + 6, total);
        assertEquals(total, JsonPath.<List<Object>>read(todos, "$.elementos").size());
        String pagina = leer("/coordinacion/documentos?tamano=5&pagina=1", c);
        assertEquals(total, JsonPath.<Integer>read(pagina, "$.total"));
        assertEquals(5, JsonPath.<List<Object>>read(pagina, "$.elementos").size());
        // Más recientes primero
        List<Integer> ids = JsonPath.read(todos, "$.elementos[*].id");
        assertEquals(ids.stream().sorted(java.util.Comparator.reverseOrder()).toList(), ids);
        // Tamaño máximo 100
        assertEquals(total, JsonPath.<List<Object>>read(leer("/coordinacion/documentos?tamano=5000", c), "$.elementos").size());
        // Campos del elemento
        Map<String, Object> e = JsonPath.<List<Map<String, Object>>>read(todos, "$.elementos[?(@.id==" + idFotoOviedo + ")]").get(0);
        assertEquals(OVIEDO, e.get("mesa"));
        assertEquals("Oviedo", e.get("concejo"));
        assertEquals("Oviedo", e.get("zona"));
        assertEquals("INCIDENCIA", e.get("tipo"));
        assertEquals("ana", e.get("usuario"));
        assertEquals("INTERVENTOR", e.get("perfil"));
        assertEquals("image/jpeg", e.get("contentType"));
        assertEquals(inc.toString(), e.get("incidencia"));
        assertNotNull(e.get("recibidaEn"));
        assertTrue(e.containsKey("bytes") && e.containsKey("nombre") && e.containsKey("descripcion"));
        // Filtros
        assertEquals(10, JsonPath.<Integer>read(leer("/coordinacion/documentos?tipo=OTRO&mesa=" + GIJON, c), "$.total"));
        assertEquals(6, JsonPath.<Integer>read(leer("/coordinacion/documentos?usuario=luis&tipo=ESCRUTINIO", c), "$.total"));
        assertEquals(6, JsonPath.<Integer>read(leer("/coordinacion/documentos?concejo=33024&tipo=ESCRUTINIO", c), "$.total"));
        long jez08 = zonas.findByCodigo("JEZ-08").orElseThrow().getId();
        assertEquals(10 + 6, JsonPath.<Integer>read(leer("/coordinacion/documentos?zona=" + jez08, c), "$.total"));
        mvc.perform(get("/coordinacion/documentos?tipo=NADA").header("Authorization", c)).andExpect(status().isUnprocessableContent());

        // La zona de Oviedo solo ve los suyos (y la foto de Oviedo se abre; la de Gijón, no)
        String suyos = leer("/coordinacion/documentos?tamano=100", z);
        assertEquals(6 + 6 + 1, JsonPath.<Integer>read(suyos, "$.total"));
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(suyos, "$.elementos[*].mesa").stream().distinct().toList());
        mvc.perform(get("/coordinacion/documentos?zona=" + jez08).header("Authorization", z)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/documentos?concejo=33024").header("Authorization", z)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/documentos?mesa=" + GIJON).header("Authorization", z))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/coordinacion/actas/" + idFotoOviedo + "/imagen").header("Authorization", z)).andExpect(status().isOk());
        int idFotoGijon = JsonPath.<List<Integer>>read(todos, "$.elementos[?(@.mesa=='" + GIJON + "')].id").get(0);
        mvc.perform(get("/coordinacion/actas/" + idFotoGijon + "/imagen").header("Authorization", z))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errores[0]").value("Fuera de tu zona"));
        mvc.perform(get("/coordinacion/actas/" + idFotoGijon + "/imagen").header("Authorization", c)).andExpect(status().isOk());
        // GET /coordinacion/actas también filtra por ámbito y lleva los tipos nuevos
        String actas = leer("/coordinacion/actas", z);
        assertEquals(List.of(OVIEDO), JsonPath.<List<String>>read(actas, "$[*].mesa").stream().distinct().toList());
        mvc.perform(get("/coordinacion/actas?mesa=" + GIJON).header("Authorization", z)).andExpect(status().isForbidden());
        assertTrue(JsonPath.<List<String>>read(leer("/coordinacion/actas", c), "$[*].tipo").containsAll(List.of("CONSTITUCION", "INCIDENCIA", "OTRO", "ESCRUTINIO")));
        // Los interventores no ven nada de esto
        mvc.perform(get("/coordinacion/documentos").header("Authorization", ana)).andExpect(status().isForbidden());
    }
}
