package es.interventores.servidor.api;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import es.interventores.servidor.dominio.*;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;

/** Fotos de actas: subida, idempotencia, permisos, límites y contadores del panel y de /mis-mesas. */
@org.springframework.boot.test.context.SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:actas;MODE=PostgreSQL;DB_CLOSE_DELAY=-1",
        "interventores.kafka.espera-ms=100",
        "interventores.kafka.multiplicador=2",
        "interventores.kafka.intentos=3",
        "interventores.panel.intervalo-ms=0",
        "interventores.actas.max-bytes=20000"})
class ActasApiTest extends BaseApiTest {
    static final String OVIEDO = "33-044-01-001-A";
    static final String GIJON = "33-024-02-003-B";
    static final String VALDES = "33-076-01-001-A";

    static final Path DIRECTORIO = crearDirectorio();

    private static Path crearDirectorio() {
        try {
            Path p = Files.createTempDirectory("actas-test");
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
    @Autowired ConcejoRepository concejos;
    @Autowired PasswordEncoder encoder;

    static byte[] imagen(String formato) {
        try {
            BufferedImage img = new BufferedImage(40, 30, BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, formato, out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    private ResultActions subir(String token, UUID uuid, String mesa, String tipo, byte[] bytes, String contentType)
            throws Exception {
        MockMultipartHttpServletRequestBuilder b = multipart("/actas")
                .file(new MockMultipartFile("foto", "../../etc/passwd.jpg", contentType, bytes))
                .param("uuidCliente", uuid.toString()).param("mesa", mesa).param("tipo", tipo)
                .param("creadoEnMovil", "2026-12-03T20:15:00+01:00");
        return mvc.perform(b.header("Authorization", token));
    }

    private ResultActions subirJpeg(String token, String mesa, String tipo) throws Exception {
        return subir(token, UUID.randomUUID(), mesa, tipo, imagen("jpg"), "image/jpeg");
    }

    @Test
    void subidaCorrectaIdempotenteYLegibleParaCoordinacion() throws Exception {
        String ana = login("ana", "clave-ana");
        UUID uuid = UUID.randomUUID();
        byte[] bytes = imagen("jpg");
        String cuerpo = subir(ana, uuid, OVIEDO, "ESCRUTINIO", bytes, "image/jpeg")
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.uuidCliente").value(uuid.toString()))
                .andExpect(jsonPath("$.mesa").value(OVIEDO))
                .andExpect(jsonPath("$.tipo").value("ESCRUTINIO"))
                .andExpect(jsonPath("$.bytes").value(bytes.length))
                .andExpect(jsonPath("$.recibidaEn").exists())
                .andReturn().getResponse().getContentAsString();
        int id = JsonPath.read(cuerpo, "$.id");

        // Reintento con el mismo uuid: 200 y la misma foto, sin duplicar
        subir(ana, uuid, OVIEDO, "ESCRUTINIO", bytes, "image/jpeg")
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));

        // El nombre del cliente no se usa: el fichero está bajo la ruta calculada por el servidor
        assertTrue(Files.exists(DIRECTORIO.resolve("33044/" + OVIEDO + "/ESCRUTINIO/" + uuid + ".jpg")));

        String coord = login("coordinacion", "cambiar-esto");
        byte[] leidos = mvc.perform(get("/coordinacion/actas/" + id + "/imagen").header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/jpeg"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("private")))
                .andReturn().getResponse().getContentAsByteArray();
        assertArrayEquals(bytes, leidos);

        mvc.perform(get("/coordinacion/actas").param("mesa", OVIEDO).header("Authorization", coord))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.id==" + id + ")].usuario").value("ana"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].perfil").value("INTERVENTOR"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].contentType").value("image/jpeg"))
                .andExpect(jsonPath("$[?(@.id==" + id + ")].mesa").value(OVIEDO));
    }

    @Test
    void aceptaPngYWebpPorSusBytesMagicos() throws Exception {
        String ana = login("ana", "clave-ana");
        subir(ana, UUID.randomUUID(), OVIEDO, "ESCRUTINIO_MUNICIPAL", imagen("png"), "application/octet-stream")
                .andExpect(status().isCreated());
        byte[] webp = new byte[64];
        System.arraycopy("RIFF".getBytes(), 0, webp, 0, 4);
        System.arraycopy("WEBPVP8 ".getBytes(), 0, webp, 8, 8);
        subir(ana, UUID.randomUUID(), OVIEDO, "ESCRUTINIO_MUNICIPAL", webp, "image/webp")
                .andExpect(status().isCreated());
    }

    @Test
    void bytesQueNoSonUnaImagenSeRechazanAunqueElContentTypeDigaJpeg() throws Exception {
        String ana = login("ana", "clave-ana");
        subir(ana, UUID.randomUUID(), OVIEDO, "ESCRUTINIO", "no soy una imagen".getBytes(), "image/jpeg")
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.errores[0]").exists());
    }

    @Test
    void fotoMasGrandeQueElMaximoDa413() throws Exception {
        String ana = login("ana", "clave-ana");
        byte[] grande = new byte[30_000];
        grande[0] = (byte) 0xFF; grande[1] = (byte) 0xD8; grande[2] = (byte) 0xFF;
        subir(ana, UUID.randomUUID(), OVIEDO, "ESCRUTINIO", grande, "image/jpeg")
                .andExpect(status().isPayloadTooLarge())
                .andExpect(jsonPath("$.errores[0]").exists());
    }

    @Test
    void laSeptimaFotoDeUnaMesaYTipoSeRechaza() throws Exception {
        String luis = login("luis", "clave-luis");
        for (int i = 0; i < 6; i++) subirJpeg(luis, GIJON, "ESCRUTINIO_MUNICIPAL").andExpect(status().isCreated());
        subirJpeg(luis, GIJON, "ESCRUTINIO_MUNICIPAL").andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.errores[0]").exists());
        // El otro tipo tiene su propio límite
        subirJpeg(luis, GIJON, "ESCRUTINIO").andExpect(status().isCreated());
    }

    @Test
    void tipoNoValidoYMesaInexistente() throws Exception {
        String ana = login("ana", "clave-ana");
        subirJpeg(ana, OVIEDO, "PARTICIPACION_12").andExpect(status().isUnprocessableContent());
        subirJpeg(ana, OVIEDO, "LO_QUE_SEA").andExpect(status().isUnprocessableContent());
        subirJpeg(ana, "33-999-99-999-Z", "ESCRUTINIO").andExpect(status().isNotFound());
    }

    @Test
    void permisosComoLosEnvios() throws Exception {
        // Interventor de otra mesa
        subirJpeg(login("ana", "clave-ana"), GIJON, "ESCRUTINIO").andExpect(status().isForbidden());
        // Apoderado de otro concejo (solo Valdés)
        Interventor v = new Interventor("avaldes", "Vale", "600000009", encoder.encode("clave-avaldes"), Perfil.APODERADO);
        v.getConcejos().add(concejos.findByIne("33076").orElseThrow());
        usuarios.save(v);
        String token = login("avaldes", "clave-avaldes");
        subirJpeg(token, OVIEDO, "ESCRUTINIO").andExpect(status().isForbidden());
        subirJpeg(token, VALDES, "ESCRUTINIO_MUNICIPAL").andExpect(status().isCreated());
        // Sin token
        mvc.perform(multipart("/actas").file(new MockMultipartFile("foto", "a.jpg", "image/jpeg", imagen("jpg")))
                        .param("uuidCliente", UUID.randomUUID().toString()).param("mesa", OVIEDO).param("tipo", "ESCRUTINIO"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void soloCoordinacionVeLasActas() throws Exception {
        String ana = login("ana", "clave-ana");
        mvc.perform(get("/coordinacion/actas").header("Authorization", ana)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/actas/1/imagen").header("Authorization", ana)).andExpect(status().isForbidden());
        mvc.perform(get("/coordinacion/actas/999999/imagen").header("Authorization", login("coordinacion", "cambiar-esto")))
                .andExpect(status().isNotFound());
    }

    @Test
    void coordinacionPuedeSubirYElPanelCuentaPorMesaYTipo() throws Exception {
        String coord = login("coordinacion", "cambiar-esto");
        subirJpeg(coord, VALDES, "ESCRUTINIO").andExpect(status().isCreated());
        subirJpeg(coord, VALDES, "ESCRUTINIO").andExpect(status().isCreated());
        String panel = mvc.perform(get("/coordinacion/panel").header("Authorization", coord))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<Integer> esc = JsonPath.read(panel, "$..mesas[?(@.codigo=='" + VALDES + "')].actas.ESCRUTINIO");
        List<Integer> mun = JsonPath.read(panel, "$..mesas[?(@.codigo=='" + VALDES + "')].actas.ESCRUTINIO_MUNICIPAL");
        assertEquals(1, esc.size());
        assertTrue(esc.get(0) >= 2);
        assertEquals(1, mun.size());
        // Una mesa sin fotos lleva ceros
        List<Integer> sin = JsonPath.read(panel, "$..mesas[?(@.codigo=='33-044-01-002-A')].actas.ESCRUTINIO");
        assertTrue(sin.isEmpty() || sin.get(0) == 0);
    }

    @Test
    void misMesasCuentaLasFotosDeEseUsuario() throws Exception {
        String pedro = login("pedro", "clave-pedro");
        mvc.perform(get("/mis-mesas").header("Authorization", pedro)).andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas[?(@.codigo=='" + OVIEDO + "')].actas.ESCRUTINIO").value(0))
                .andExpect(jsonPath("$.mesas[?(@.codigo=='" + OVIEDO + "')].actas.ESCRUTINIO_MUNICIPAL").value(0));
        subirJpeg(pedro, OVIEDO, "ESCRUTINIO").andExpect(status().isCreated());
        subirJpeg(pedro, OVIEDO, "ESCRUTINIO").andExpect(status().isCreated());
        subirJpeg(pedro, GIJON, "ESCRUTINIO_MUNICIPAL").andExpect(status().isCreated());
        mvc.perform(get("/mis-mesas").header("Authorization", pedro)).andExpect(status().isOk())
                .andExpect(jsonPath("$.mesas[?(@.codigo=='" + OVIEDO + "')].actas.ESCRUTINIO").value(2))
                .andExpect(jsonPath("$.mesas[?(@.codigo=='" + OVIEDO + "')].actas.ESCRUTINIO_MUNICIPAL").value(0))
                .andExpect(jsonPath("$.mesas[?(@.codigo=='" + GIJON + "')].actas.ESCRUTINIO_MUNICIPAL").value(1));
    }
}
