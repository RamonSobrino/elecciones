/*
 * Generador de la presentación comercial de Interventores Asturias.
 * Uso (desde la raíz del repo):  node docs/comercial/generador/presentacion.js
 * Requiere: pptxgenjs, react, react-dom, react-icons y sharp (npm install ...).
 * Si no están instalados globalmente, usar NODE_PATH=<carpeta con node_modules>.
 * Texto y cifras: docs/comercial/contenido.md (única fuente).
 */
const path = require("path");
const fs = require("fs");
const pptxgen = require("pptxgenjs");
const React = require("react");
const ReactDOMServer = require("react-dom/server");
const sharp = require("sharp");
const fa = require("react-icons/fa");

const SKILL = process.env.PPTX_SKILL_DIR || "/mnt/skills/public/pptx";
const { applyTheme } = require(path.join(SKILL, "scripts", "apply_theme.js"));

const IMG = path.join(__dirname, "..", "imagenes");
const SALIDA = path.join(__dirname, "..", "presentacion-comercial.pptx");

const THEME = {
  name: "Interventores Asturias",
  headFontFace: "Calibri",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1F2937", lt1: "FFFFFF", dk2: "14213D", lt2: "F3F5F8",
    accent1: "1F4E79", accent2: "0F766E", accent3: "D97706", accent4: "6B7280",
    accent5: "DCE6F0", accent6: "CBD5E1", hlink: "1F4E79", folHlink: "6B7280",
  },
};
// Hex equivalentes (solo para iconos rasterizados)
const HEX = { noche: "14213D", acero: "1F4E79", verde: "0F766E", ambar: "D97706", blanco: "FFFFFF" };

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.33 x 7.5
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
pres.title = "Interventores Asturias - Presentación comercial";
pres.author = "Interventores Asturias";
const C = pres.SchemeColor;
const W = 13.33;
const MX = 0.6; // margen lateral
const CW = W - 2 * MX;

// ---------- utilidades ----------
async function icono(nombre, colorHex) {
  const comp = fa[nombre];
  if (!comp) throw new Error("Icono inexistente: " + nombre);
  const svg = ReactDOMServer.renderToStaticMarkup(React.createElement(comp, { color: "#" + colorHex, size: 256 }));
  const buf = await sharp(Buffer.from(svg)).resize(256, 256, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return "image/png;base64," + buf.toString("base64");
}
const sombra = () => ({ type: "outer", color: "000000", opacity: 0.12, blur: 6, offset: 2, angle: 90 });

async function ajustar(fichero, bx, by, bw, bh) {
  const m = await sharp(path.join(IMG, fichero)).metadata();
  const r = m.width / m.height;
  let w = bw, h = bw / r;
  if (h > bh) { h = bh; w = bh * r; }
  return { x: bx + (bw - w) / 2, y: by + (bh - h) / 2, w, h };
}
// Imagen con marco blanco y sombra; devuelve su caja
async function captura(slide, fichero, bx, by, bw, bh, nombre, alt) {
  const b = await ajustar(fichero, bx, by, bw, bh);
  const pad = 0.06;
  slide.addShape(pres.ShapeType.rect, {
    x: b.x - pad, y: b.y - pad, w: b.w + 2 * pad, h: b.h + 2 * pad,
    fill: { color: C.background1 }, line: { color: C.accent6, width: 0.75 }, shadow: sombra(), objectName: "Marco " + nombre,
  });
  slide.addImage({ path: path.join(IMG, fichero), x: b.x, y: b.y, w: b.w, h: b.h, altText: alt, objectName: nombre });
  return b;
}
function pie(slide, texto, x, y, w, oscuro = false, align = "left") {
  slide.addText(texto, {
    x, y, w, h: 0.3, fontSize: 11, italic: true, align, margin: 0, isTextBox: true,
    color: oscuro ? C.accent6 : C.accent4, objectName: "Pie de imagen",
  });
}
function circuloIcono(slide, img, x, y, d, colorFondo, nombre) {
  slide.addShape(pres.ShapeType.ellipse, { x, y, w: d, h: d, fill: { color: colorFondo }, line: { color: colorFondo, width: 0 }, objectName: "Círculo " + nombre });
  const p = d * 0.26;
  slide.addImage({ data: img, x: x + p, y: y + p, w: d - 2 * p, h: d - 2 * p, altText: nombre, objectName: "Icono " + nombre });
}
function tarjeta(slide, x, y, w, h, nombre, relleno) {
  slide.addShape(pres.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.1, fill: { color: relleno || C.background1 }, line: { color: C.accent6, width: 0.5 },
    shadow: sombra(), objectName: "Tarjeta " + nombre,
  });
}
function viñetas(slide, items, x, y, w, h, fs = 16, color = C.text1) {
  const arr = items.map((t, i) => {
    const o = { bullet: { indent: 18 }, breakLine: i < items.length - 1, paraSpaceAfter: 14 };
    if (Array.isArray(t)) { // [negrita, resto]
      return [{ text: t[0], options: { ...o, bold: true, breakLine: false } }, { text: t[1], options: { bullet: false, breakLine: i < items.length - 1 } }];
    }
    return [{ text: t, options: o }];
  }).flat();
  slide.addText(arr, { x, y, w, h, fontSize: fs, color, valign: "top", margin: 0, isTextBox: true, objectName: "Viñetas" });
}

// ---------- layouts ----------
function definirLayouts() {
  const pieLayout = (color) => ({
    text: { text: "Interventores Asturias", options: { x: MX, y: 7.0, w: 4, h: 0.3, fontSize: 11, color, margin: 0 } },
  });
  pres.defineSlideMaster({
    title: "PORTADA", background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.7, y: 1.7, w: 6.6, h: 1.8, fontSize: 52, bold: true, color: C.background1, align: "left", valign: "bottom", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "lema", type: "body", x: 0.7, y: 3.7, w: 6.4, h: 1.5, fontSize: 20, italic: true, color: C.accent5, align: "left", valign: "top", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "subtitulo", type: "body", x: 0.7, y: 5.6, w: 6.4, h: 0.5, fontSize: 18, bold: true, color: C.accent3, align: "left", valign: "top", margin: 0 }, text: "" } },
    ],
  });
  pres.defineSlideMaster({
    title: "CIERRE", background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: 1.2, y: 1.9, w: 10.93, h: 2.2, fontSize: 40, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0 }, text: "" } },
      { placeholder: { options: { name: "contacto", type: "body", x: 1.2, y: 4.6, w: 10.93, h: 0.6, fontSize: 22, bold: true, color: C.accent3, align: "center", valign: "middle", margin: 0 }, text: "" } },
      pieLayout("CBD5E1"),
    ],
    slideNumber: { x: W - 1.1, y: 7.0, w: 0.5, h: 0.3, fontSize: 11, color: "CBD5E1", align: "right" },
  });
  pres.defineSlideMaster({
    title: "DESTACADO", background: { color: C.text2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.35, w: CW, h: 0.85, fontSize: 34, bold: true, color: C.background1, align: "left", valign: "middle", margin: 0 }, text: "" } },
      pieLayout("CBD5E1"),
    ],
    slideNumber: { x: W - 1.1, y: 7.0, w: 0.5, h: 0.3, fontSize: 11, color: "CBD5E1", align: "right" },
  });
  pres.defineSlideMaster({
    title: "CONTENIDO", background: { color: C.background2 },
    objects: [
      { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.4, w: CW, h: 0.85, fontSize: 34, bold: true, color: C.text2, align: "left", valign: "middle", margin: 0 }, text: "" } },
      pieLayout("6B7280"),
    ],
    slideNumber: { x: W - 1.1, y: 7.0, w: 0.5, h: 0.3, fontSize: 11, color: "6B7280", align: "right" },
  });
}

// ---------- diapositivas ----------
async function construir() {
  definirLayouts();
  const ic = {};
  const lista = {
    reloj: ["FaClock", HEX.blanco], aviso: ["FaExclamationTriangle", HEX.blanco], ojo: ["FaEyeSlash", HEX.blanco], rayo: ["FaBolt", HEX.blanco],
    movil: ["FaMobileAlt", HEX.blanco], servidor: ["FaServer", HEX.blanco], grafico: ["FaChartBar", HEX.blanco],
    candado: ["FaLock", HEX.blanco], sync: ["FaSyncAlt", HEX.blanco], camara: ["FaCamera", HEX.blanco], historial: ["FaHistory", HEX.blanco],
    capas: ["FaLayerGroup", HEX.blanco], orden: ["FaSortAmountDown", HEX.blanco], escudo: ["FaShieldAlt", HEX.blanco],
    check: ["FaCheckCircle", HEX.verde], cheque: ["FaCheck", HEX.blanco], usuarios: ["FaUsers", HEX.blanco], bd: ["FaDatabase", HEX.blanco],
    mapa: ["FaMapMarkedAlt", HEX.blanco], puerta: ["FaDoorOpen", HEX.blanco], campana: ["FaBell", HEX.blanco],
    linea: ["FaChartLine", HEX.blanco], semaforo: ["FaTrafficLight", HEX.blanco], carpeta: ["FaFolderOpen", HEX.blanco],
  };
  for (const [k, [n, c]] of Object.entries(lista)) ic[k] = await icono(n, c);
  const iconoChk = ic.check;

  // 1. Portada
  pres.addSection({ title: "Apertura" });
  let s = pres.addSlide({ masterName: "PORTADA", sectionTitle: "Apertura" });
  s.addText("Interventores Asturias", { placeholder: "title" });
  s.addText("Los datos de cada mesa, en directo y sin errores, la misma noche electoral.", { placeholder: "lema" });
  s.addText("Elecciones autonómicas y municipales · Asturias", { placeholder: "subtitulo" });
  const bp = await captura(s, "panel-resultados.jpg", 7.9, 0.9, 4.9, 5.3, "Captura panel de resultados", "Panel de coordinación con resultados en directo");
  pie(s, "Simulación con datos aleatorios", bp.x, bp.y + bp.h + 0.18, bp.w, true, "left");
  s.addNotes("Presentamos Interventores Asturias: una solución para que los datos de cada mesa lleguen a coordinación en directo y sin errores. Está pensada para las elecciones autonómicas y municipales de Asturias. En los próximos minutos veremos qué problema resuelve, cómo funciona y cómo se ha probado.");

  // 2. Problema
  pres.addSection({ title: "Producto" });
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("El problema: la noche electoral por teléfono y hojas", { placeholder: "title" });
  s.addText("Los datos llegan a la sede por llamadas, mensajes y hojas que alguien vuelve a teclear.", { x: MX, y: 1.45, w: CW, h: 0.5, fontSize: 18, color: C.text1, margin: 0, isTextBox: true, objectName: "Entradilla" });
  const prob = [
    ["reloj", "Retraso", "La coordinación ve los resultados tarde y por partes."],
    ["aviso", "Errores", "Cifras mal copiadas, sumas que no cuadran, mesas contadas dos veces."],
    ["ojo", "Puntos ciegos", "No se sabe qué mesas faltan ni a quién llamar."],
    ["rayo", "Picos imposibles", "Entre las 20 y las 22 h llegan a la vez los escrutinios de todas las mesas."],
  ];
  const cw2 = (CW - 3 * 0.3) / 4;
  prob.forEach(([i, t, d], n) => {
    const x = MX + n * (cw2 + 0.3), y = 2.4;
    tarjeta(s, x, y, cw2, 3.9, t);
    circuloIcono(s, ic[i], x + 0.3, y + 0.35, 0.9, C.accent1, t);
    s.addText(t, { x: x + 0.3, y: y + 1.45, w: cw2 - 0.6, h: 0.5, fontSize: 22, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: "Título " + t });
    s.addText(d, { x: x + 0.3, y: y + 2.05, w: cw2 - 0.6, h: 1.6, fontSize: 16, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto " + t });
  });
  s.addNotes("Hoy la noche electoral depende de llamadas, mensajes y hojas que alguien reteclea. Eso provoca retraso, errores de copia, puntos ciegos sobre qué mesas faltan y un pico imposible de gestionar entre las 20 y las 22 horas, cuando llegan a la vez todos los escrutinios.");

  // 3. Solución
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("La solución: tres piezas que trabajan juntas", { placeholder: "title" });
  const sol = [
    ["movil", "App del interventor", "Confirma la constitución, avisa de incidencias y envía participación y escrutinios, con foto del acta. Android; iPhone desde el navegador. Funciona sin cobertura.", C.accent1],
    ["servidor", "Servidor central", "Comprueba cada envío, evita duplicados y guarda el historial de correcciones.", C.accent2],
    ["grafico", "Panel de coordinación", "Resultados en directo, escaños y concejales, seguimiento de la jornada por zonas, mesas pendientes y usuarios. Se actualiza solo.", C.accent1],
  ];
  const cw3 = (CW - 2 * 0.4) / 3;
  sol.forEach(([i, t, d, col], n) => {
    const x = MX + n * (cw3 + 0.4), y = 1.6;
    tarjeta(s, x, y, cw3, 4.9, t);
    circuloIcono(s, ic[i], x + (cw3 - 1.3) / 2, y + 0.45, 1.3, col, t);
    s.addText(t, { x: x + 0.3, y: y + 2.0, w: cw3 - 0.6, h: 0.55, fontSize: 24, bold: true, color: C.text2, align: "center", margin: 0, isTextBox: true, objectName: "Título " + t });
    s.addText(d, { x: x + 0.35, y: y + 2.7, w: cw3 - 0.7, h: 2.0, fontSize: 16, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto " + t });
  });
  s.addNotes("La solución son tres piezas. La app del interventor, que envía los datos de su mesa incluso sin cobertura. El servidor central, que valida cada dato, evita duplicados y conserva el historial. Y el panel de coordinación, que se actualiza solo y muestra resultados, escaños, seguimiento de la jornada por zonas y mesas pendientes.");

  // 4. Por qué elegir (destacada)
  s = pres.addSlide({ masterName: "DESTACADO", sectionTitle: "Producto" });
  s.addText("Por qué elegir Interventores Asturias", { placeholder: "title" });
  s.addText("Para un partido o agrupación que quiere sus datos la misma noche.", { x: MX, y: 1.3, w: CW, h: 0.45, fontSize: 18, italic: true, color: C.accent5, margin: 0, isTextBox: true, objectName: "Entradilla" });
  const razones = [
    ["Especialista en la noche electoral", "No es un CRM genérico de campaña: está hecho para esa noche."],
    ["Datos validados en origen", "Votantes dentro del censo, sumas que cuadran, sin duplicados, historial y dato fijado por coordinación."],
    ["Escaños en directo", "D'Hondt autonómico por circunscripción (barrera del 3 %) y concejales por ayuntamiento (5 %)."],
    ["Dos escrutinios por mesa", "Autonómico y municipal, en elecciones concurrentes."],
    ["Funciona sin cobertura", "Cola en el móvil y reenvío automático al recuperar señal."],
    ["Probado a escala real", "1.443 mesas oficiales: 13.033 peticiones en 72 s, sin errores."],
    ["Protección de datos (RGPD)", "Datos mínimos, acceso por perfil y zona, claves sin email ni SMS, fotos sin salir a terceros ni a IA externa."],
    ["Organización territorial real", "18 zonas de las Juntas Electorales de Zona y un coordinador por zona."],
  ];
  const rw = (CW - 3 * 0.25) / 4, rh = 2.35;
  razones.forEach(([t, d], n) => {
    const x = MX + (n % 4) * (rw + 0.25), y = 2.0 + Math.floor(n / 4) * (rh + 0.25);
    tarjeta(s, x, y, rw, rh, t);
    s.addShape(pres.ShapeType.ellipse, { x: x + 0.2, y: y + 0.2, w: 0.5, h: 0.5, fill: { color: C.accent3 }, line: { color: C.accent3, width: 0 }, objectName: "Número razón " + (n + 1) });
    s.addText(String(n + 1), { x: x + 0.2, y: y + 0.2, w: 0.5, h: 0.5, fontSize: 17, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Cifra razón " + (n + 1) });
    s.addText(t, { x: x + 0.8, y: y + 0.15, w: rw - 0.95, h: 0.6, fontSize: 14, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true, objectName: "Título razón " + (n + 1) });
    s.addText(d, { x: x + 0.2, y: y + 0.9, w: rw - 0.4, h: rh - 1.05, fontSize: 14, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto razón " + (n + 1) });
  });
  s.addNotes("Esta es la diapositiva clave para decidir. Primera razón: es un especialista en la noche electoral, no un CRM genérico de campaña. Segunda: los datos se validan en origen, así que no entran cifras que no cuadran. Tercera: escaños en directo con D'Hondt y las barreras legales. Cuarta: dos escrutinios por mesa, autonómico y municipal, porque las elecciones son concurrentes. Quinta: funciona sin cobertura. Sexta: está probado con la simulación de las 1.443 mesas oficiales, 13.033 peticiones en 72 segundos sin errores. Séptima: protección de datos sólida, con datos personales mínimos, acceso por perfil y zona, y las fotos de actas sin salir a servicios de terceros ni a inteligencia artificial externa. Octava: organización territorial real, con las zonas de las Juntas Electorales de Zona y un coordinador por zona.");

  // 5. Jornada
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("La jornada electoral, hora a hora", { placeholder: "title" });
  const hitos = [["8-9:30", "Constitución"], ["12", "Participación"], ["14", "Participación"], ["16", "Participación"], ["18", "Participación"], ["20-22", "Escrutinios"]];
  const ancho = CW / 6;
  const yLinea = 2.4;
  s.addShape(pres.ShapeType.line, { x: MX + ancho / 2, y: yLinea, w: ancho * 5, h: 0, line: { color: C.accent1, width: 3 }, objectName: "Línea de tiempo" });
  hitos.forEach(([h, t], n) => {
    const cx = MX + ancho * n + ancho / 2;
    const esp = n === 0 || n === 5;
    const d = 1.0;
    s.addShape(pres.ShapeType.ellipse, { x: cx - d / 2, y: yLinea - d / 2, w: d, h: d, fill: { color: n === 5 ? C.accent3 : (n === 0 ? C.accent2 : C.accent1) }, line: { color: C.background2, width: 3 }, objectName: "Hito " + h });
    s.addText(h, { x: cx - d / 2, y: yLinea - d / 2, w: d, h: d, fontSize: esp ? 16 : 22, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Hora " + h });
    s.addText(n === 0 ? "de la mañana" : (n === 5 ? "tras el cierre" : "horas"), { x: cx - 0.9, y: yLinea + d / 2 + 0.08, w: 1.8, h: 0.3, fontSize: 13, color: C.accent4, align: "center", margin: 0, isTextBox: true, objectName: "Etiqueta " + h });
  });
  const yc = 3.75, hc = 2.15;
  const card = (x, w, tit, col, txt, nom) => {
    tarjeta(s, x, yc, w, hc, nom);
    s.addText([
      { text: tit, options: { bold: true, fontSize: 18, color: col, breakLine: true } },
      { text: txt, options: { fontSize: 13, color: C.text1 } },
    ], { x: x + 0.2, y: yc + 0.12, w: w - 0.4, h: hc - 0.24, valign: "top", margin: 0, isTextBox: true, objectName: "Texto " + nom });
  };
  card(MX, ancho - 0.1, "Constitución", C.accent2, "El interventor confirma si la mesa se ha constituido y a qué hora, con foto del acta.", "constitución");
  card(MX + ancho, ancho * 4 - 0.1, "Participación", C.accent1, "Los votantes de la mesa, común a autonómicas y municipales. Coordinación la ve por hora en Asturias, circunscripción, concejo y mesa, comparada con las Autonómicas 2023, y sabe qué mesas no han informado.", "participación");
  card(MX + ancho * 5, ancho, "Escrutinios", C.accent3, "Autonómico y municipal, con foto del acta.", "escrutinios");
  s.addText("En cualquier momento: incidencias desde la mesa y correcciones (quedan como versión nueva; coordinación puede fijar un dato).", {
    x: MX, y: 6.1, w: CW, h: 0.6, fontSize: 15, italic: true, color: C.accent1, margin: 0, valign: "middle", isTextBox: true, objectName: "Nota incidencias",
  });
  s.addNotes("La jornada empieza por la mañana: entre las 8 y las 9:30 el interventor confirma si su mesa se ha constituido. A las 12, 14, 16 y 18 horas envía los votantes de su mesa. Tras el cierre, con el pico entre las 20 y las 22 horas, envía el escrutinio autonómico y el municipal con la foto del acta. En cualquier momento puede avisar de una incidencia o corregir un dato enviando una versión nueva.");

  // 6. Seguimiento de la jornada
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Seguimiento de la jornada", { placeholder: "title" });
  const seg = [
    ["mapa", "Coordinadores por zona", "18 zonas de las Juntas Electorales de Zona, editables. Cada coordinador ve y gestiona solo lo suyo."],
    ["puerta", "Mesa constituida", "El interventor confirma la constitución desde el móvil; coordinación ve cuántas faltan."],
    ["campana", "Incidencias en directo", "Con estado (abierta, en gestión, resuelta) y respuesta al interventor."],
    ["linea", "Participación frente a 2023", "Las 14 y 18 h frente al avance oficial de toda Asturias; el cierre, por concejo."],
    ["semaforo", "Semáforo de cobertura", "Mesas sin interventor, solo con apoderado o con interventor que no ha entrado."],
    ["carpeta", "Documentos", "Actas de escrutinio y de constitución, fotos de incidencias y otros papeles."],
  ];
  const sw3 = (CW - 2 * 0.3) / 3, sh3 = 2.55;
  seg.forEach(([i, t, d], n) => {
    const x = MX + (n % 3) * (sw3 + 0.3), y = 1.5 + Math.floor(n / 3) * (sh3 + 0.3);
    tarjeta(s, x, y, sw3, sh3, t);
    circuloIcono(s, ic[i], x + 0.3, y + 0.3, 0.8, C.accent2, t);
    s.addText(t, { x: x + 1.3, y: y + 0.3, w: sw3 - 1.5, h: 0.8, fontSize: 19, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true, objectName: "Título " + t });
    s.addText(d, { x: x + 0.3, y: y + 1.3, w: sw3 - 0.6, h: 1.15, fontSize: 15, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto " + t });
  });
  s.addNotes("Además de los resultados, coordinación sigue cómo va la jornada. Hay coordinadores por zona: las 18 zonas de las Juntas Electorales de Zona, que se pueden editar, y cada coordinador ve solo sus mesas, usuarios, incidencias y documentos. Se confirma la constitución de cada mesa. Las incidencias llegan en directo con su estado y se responde al interventor. La participación se compara con las Autonómicas 2023 a la misma hora: a las 14 y 18 horas frente al avance oficial de toda Asturias, y el cierre por concejo. El semáforo de cobertura señala mesas sin interventor, solo con apoderado o con interventor que aún no ha entrado. Y todos los documentos están a mano.");

  // 7. Jornada en el panel
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("La pestaña Jornada, de un vistazo", { placeholder: "title" });
  const b7j = await captura(s, "jornada.jpg", MX, 1.5, 7.9, 4.6, "Captura Jornada", "Pestaña Jornada del panel de coordinación");
  pie(s, "Simulación con datos aleatorios", b7j.x, b7j.y + b7j.h + 0.2, b7j.w);
  const llj = [
    ["Constitución de mesas", "Constituidas, no constituidas y sin dato, por zona, concejo y mesa."],
    ["Cobertura de mesas", "Verde, ámbar y rojo, con nombre y teléfono para llamar."],
    ["Frente a Autonómicas 2023", "Participación a cada hora; sin referencia oficial, el panel lo indica."],
  ];
  const xj = 8.85, wj = W - MX - xj;
  llj.forEach(([t, d], n) => {
    const y = 1.5 + n * 1.6;
    tarjeta(s, xj, y, wj, 1.4, t);
    s.addText([
      { text: t, options: { bold: true, fontSize: 17, color: C.accent2, breakLine: true } },
      { text: d, options: { fontSize: 13, color: C.text1 } },
    ], { x: xj + 0.2, y: y + 0.1, w: wj - 0.4, h: 1.2, valign: "middle", margin: 0, isTextBox: true, objectName: "Llamada " + t });
  });
  s.addNotes("Esta es la pestaña Jornada. Arriba, la constitución de las mesas: cuántas están constituidas, cuántas no y de cuántas no hay dato. A su lado, la cobertura con el semáforo, y las incidencias por estado. Debajo, la participación a cada hora frente a las Autonómicas 2023. Para las 12 y las 16 horas no hay referencia oficial y el panel lo dice. La captura es de una simulación.");

  // 8. Zonas
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Coordinadores por zona", { placeholder: "title" });
  const b8z = await captura(s, "zonas.jpg", MX, 1.5, 7.0, 4.7, "Captura Zonas", "Zonas: las 18 Juntas Electorales de Zona con sus concejos");
  pie(s, "Simulación con datos aleatorios", b8z.x, b8z.y + b8z.h + 0.2, b8z.w);
  const xz = 8.0, wz = W - MX - xz;
  s.addText("18", { x: xz, y: 1.45, w: wz, h: 1.0, fontSize: 60, bold: true, color: C.accent3, margin: 0, isTextBox: true, objectName: "Cifra 18" });
  s.addText("zonas, las Juntas Electorales de Zona", { x: xz, y: 2.45, w: wz, h: 0.5, fontSize: 17, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: "Leyenda 18" });
  viñetas(s, [
    "Editables desde el panel: renombrar, crear, mover concejos y restablecer",
    "Cada coordinador ve y gestiona solo sus mesas, usuarios, incidencias y documentos",
    "Fuera de su zona no accede a nada",
    "Coordinación central lo ve todo",
  ], xz, 3.2, wz, 3.3, 16);
  s.addNotes("La organización territorial es real: partimos de las 18 Juntas Electorales de Zona de Asturias, con sus concejos, y se pueden editar desde el panel. Cada coordinador de zona ve y gestiona solo sus mesas, sus usuarios, sus incidencias y sus documentos; fuera de su zona no accede a nada. La coordinación central lo ve todo.");

  // 9. Incidencias y documentos
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Incidencias y documentos en directo", { placeholder: "title" });
  const colw = (CW - 0.5) / 2;
  const bi = await captura(s, "incidencias.jpg", MX, 1.45, colw, 3.7, "Captura incidencias", "Lista de incidencias en directo");
  pie(s, "Simulación con datos aleatorios", bi.x, bi.y + bi.h + 0.15, bi.w);
  const bd = await captura(s, "documentos.jpg", MX + colw + 0.5, 1.45, colw, 3.7, "Captura documentos", "Cuadrícula de documentos");
  pie(s, "Simulación con datos aleatorios", bd.x, bd.y + bd.h + 0.15, bd.w);
  viñetas(s, [
    [ "Incidencias: ", "el interventor avisa desde el móvil; coordinación cambia el estado y responde." ],
    [ "Aviso visible ", "de las abiertas de gravedad alta; cada cambio queda en el historial." ],
  ], MX, 5.65, colw, 1.2, 15);
  viñetas(s, [
    [ "Documentos: ", "actas de escrutinio y de constitución, fotos de incidencias y otros papeles." ],
    [ "Filtros y visor ", "por zona, concejo, mesa y tipo, para coordinación central y de zona." ],
  ], MX + colw + 0.5, 5.65, colw, 1.2, 15);
  s.addNotes("A la izquierda, las incidencias: el interventor avisa desde el móvil con categoría, gravedad, descripción y fotos; coordinación las ve en directo, las pasa a en gestión o resuelta y responde, y el interventor lee la respuesta. Las abiertas de gravedad alta se avisan de forma visible y cada cambio queda en el historial. A la derecha, los documentos: actas, fotos de incidencias y otros papeles de todas las mesas, con filtros y visor, visibles para la coordinación central y la de zona, cada una con lo suyo.");

  // 5. App
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("App del interventor y del apoderado", { placeholder: "title" });
  viñetas(s, [
    [ "Acceso con usuario y contraseña: ", "ve su mesa; el apoderado, todas las de sus concejos." ],
    [ "Constitución e incidencias: ", "confirma la mesa y avisa a coordinación, con fotos." ],
    [ "Formularios guiados: ", "participación a las 12, 14, 16 y 18 h y los dos escrutinios." ],
    [ "Foto del acta original ", "en cada escrutinio, enviada al servidor central." ],
    [ "Validación antes de enviar: ", "los votantes no superan el censo y las sumas cuadran." ],
    [ "Estado de cada envío: ", "aceptado, guardado o rechazado, con el motivo." ],
    [ "Android con APK; ", "iPhone desde el navegador, sin App Store." ],
  ], MX, 1.6, 8.3, 5.2, 19);
  const px = 9.6, py = 1.4, pw = 2.5, ph = 5.1;
  s.addShape(pres.ShapeType.roundRect, { x: px, y: py, w: pw, h: ph, rectRadius: 0.3, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, shadow: sombra(), objectName: "Marco de móvil" });
  const bm = await ajustar("movil-panel.jpg", px + 0.14, py + 0.3, pw - 0.28, ph - 0.6);
  s.addImage({ path: path.join(IMG, "movil-panel.jpg"), x: bm.x, y: bm.y, w: bm.w, h: bm.h, altText: "Panel de coordinación consultado desde el móvil", objectName: "Captura móvil" });
  pie(s, "Panel en el móvil. Simulación con datos aleatorios", px - 0.55, py + ph + 0.12, pw + 1.1, false, "center");
  s.addNotes("El interventor entra con su usuario y ve su mesa; el apoderado ve todas las de sus concejos. Los formularios le guían y comprueban los datos antes de enviar. Cada escrutinio lleva la foto del acta original. En Android se instala el APK y en iPhone funciona desde el navegador. A la derecha, el panel consultado desde un móvil.");

  // Así se ve: móvil
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Así se ve: la app en el móvil", { placeholder: "title" });
  const bmp = await captura(s, "movil-pantallas.jpg", MX, 1.45, 6.9, 5.0, "Captura pantallas móvil", "Tres pantallas de la app del interventor");
  pie(s, "Mi mesa, constitución e incidencias. Simulación", bmp.x, bmp.y + bmp.h + 0.2, bmp.w);
  const telefonos = [["movil-constitucion.jpg", "Constitución con foto del acta"], ["movil-incidencia.jpg", "Nueva incidencia"]];
  for (let n = 0; n < 2; n++) {
    const px2 = 7.95 + n * 2.6, py2 = 1.45, pw2 = 2.3, ph2 = 4.55;
    s.addShape(pres.ShapeType.roundRect, { x: px2, y: py2, w: pw2, h: ph2, rectRadius: 0.25, fill: { color: C.text2 }, line: { color: C.text2, width: 0 }, shadow: sombra(), objectName: "Marco de móvil " + (n + 1) });
    const bb = await ajustar(telefonos[n][0], px2 + 0.14, py2 + 0.3, pw2 - 0.28, ph2 - 0.6);
    s.addImage({ path: path.join(IMG, telefonos[n][0]), x: bb.x, y: bb.y, w: bb.w, h: bb.h, altText: telefonos[n][1], objectName: "Captura móvil " + (n + 1) });
    s.addText(telefonos[n][1], { x: px2 - 0.1, y: py2 + ph2 + 0.12, w: pw2 + 0.2, h: 0.5, fontSize: 12, italic: true, align: "center", valign: "top", margin: 0, color: C.accent4, isTextBox: true, objectName: "Pie móvil " + (n + 1) });
  }
  s.addText("Simulación con datos aleatorios", { x: 7.95, y: 6.65, w: 4.9, h: 0.3, fontSize: 11, italic: true, align: "center", margin: 0, color: C.accent4, isTextBox: true, objectName: "Pie simulación" });
  s.addNotes("Así se ve la app en el móvil. A la izquierda, tres pantallas: Mi mesa con las participaciones y escrutinios, la constitución de la mesa con foto del acta, y las incidencias con la respuesta de coordinación y otros documentos. A la derecha, la confirmación de constitución y el formulario de nueva incidencia con categoría, gravedad, descripción y foto. Son capturas de una simulación.");

  // 6. Sin cobertura
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Sin cobertura no se pierde nada", { placeholder: "title" });
  const cajas = [
    ["Móvil", "Guarda el envío en una cola local", C.accent1],
    ["Reenvío automático", "Al recuperar señal, sin intervención", C.accent2],
    ["Servidor central", "Valida y guarda una sola vez", C.accent1],
  ];
  const bw = 3.2, gap = (CW - 3 * bw) / 2, by = 1.6, bh = 1.7;
  cajas.forEach(([t, d, col], n) => {
    const x = MX + n * (bw + gap);
    s.addShape(pres.ShapeType.roundRect, { x, y: by, w: bw, h: bh, rectRadius: 0.12, fill: { color: col }, line: { color: col, width: 0 }, shadow: sombra(), objectName: "Caja " + t });
    s.addText([
      { text: t, options: { bold: true, fontSize: 22, color: C.background1, breakLine: true } },
      { text: d, options: { fontSize: 15, color: C.background1 } },
    ], { x: x + 0.2, y: by + 0.1, w: bw - 0.4, h: bh - 0.2, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Texto " + t });
    if (n < 2) s.addShape(pres.ShapeType.rightArrow, { x: x + bw + 0.12, y: by + bh / 2 - 0.25, w: gap - 0.24, h: 0.5, fill: { color: C.accent3 }, line: { color: C.accent3, width: 0 }, objectName: "Flecha " + (n + 1) });
  });
  const yb = 3.9, hb = 2.3;
  tarjeta(s, MX, yb, 5.8, hb, "identificador");
  circuloIcono(s, ic.cheque, MX + 0.3, yb + 0.3, 0.8, C.accent2, "Identificador único");
  s.addText([
    { text: "Un identificador único por envío", options: { bold: true, fontSize: 20, color: C.text2, breakLine: true } },
    { text: "Aunque se reenvíe varias veces, el dato se guarda una sola vez.", options: { fontSize: 16, color: C.text1 } },
  ], { x: MX + 1.3, y: yb + 0.3, w: 4.2, h: 1.9, valign: "top", margin: 0, isTextBox: true, objectName: "Texto identificador" });
  const xs = MX + 5.8 + 0.4, ws = CW - 5.8 - 0.4;
  tarjeta(s, xs, yb, ws, hb, "estados");
  s.addText("El interventor ve el estado de cada envío", { x: xs + 0.3, y: yb + 0.25, w: ws - 0.6, h: 0.5, fontSize: 20, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: "Título estados" });
  const est = [["Aceptado", C.accent1], ["Guardado", C.accent2], ["Rechazado", C.accent3]];
  const ew = (ws - 0.6 - 2 * 0.2) / 3;
  est.forEach(([t, col], n) => {
    s.addShape(pres.ShapeType.roundRect, { x: xs + 0.3 + n * (ew + 0.2), y: yb + 1.0, w: ew, h: 0.7, rectRadius: 0.35, fill: { color: col }, line: { color: col, width: 0 }, objectName: "Estado " + t });
    s.addText(t, { x: xs + 0.3 + n * (ew + 0.2), y: yb + 1.0, w: ew, h: 0.7, fontSize: 16, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Texto estado " + t });
  });
  s.addText("Si se rechaza, se muestra el motivo.", { x: xs + 0.3, y: yb + 1.85, w: ws - 0.6, h: 0.4, fontSize: 15, color: C.text1, margin: 0, isTextBox: true, objectName: "Nota rechazo" });
  s.addNotes("En un colegio puede no haber cobertura. Por eso cada envío se guarda primero en el móvil y se reenvía solo cuando vuelve la señal. Cada envío lleva un identificador único, de modo que un reenvío nunca genera un duplicado. El interventor ve en todo momento si su dato está aceptado, guardado o rechazado.");

  // 7. Panel en directo
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Panel de coordinación en directo", { placeholder: "title" });
  const b7 = await captura(s, "panel-resultados.jpg", MX, 1.5, 5.4, 4.95, "Captura panel de resultados", "Panel de coordinación con hemiciclo y resultados");
  pie(s, "Simulación con datos aleatorios", b7.x, b7.y + b7.h + 0.2, b7.w);
  const llam = [
    ["Hemiciclo de 45 escaños", "Se actualiza solo, sin recargar la página, con el porcentaje escrutado y la participación por hora."],
    ["D'Hondt con barrera del 3 %", "Por circunscripción: Central 34, Occidental 6 y Oriental 5 escaños."],
    ["Último escaño", "Indica qué candidatura lo disputa y por cuántos votos."],
  ];
  const xl = 6.7, wl = W - MX - xl;
  llam.forEach(([t, d], n) => {
    const y = 1.5 + n * 1.7;
    tarjeta(s, xl, y, wl, 1.5, t);
    s.addText([
      { text: t, options: { bold: true, fontSize: 20, color: C.accent2, breakLine: true } },
      { text: d, options: { fontSize: 15, color: C.text1 } },
    ], { x: xl + 0.3, y: y + 0.12, w: wl - 0.6, h: 1.26, valign: "middle", margin: 0, isTextBox: true, objectName: "Llamada " + t });
  });
  s.addNotes("Este es el corazón para coordinación. El panel se actualiza solo y muestra el hemiciclo de 45 escaños con el reparto D'Hondt por circunscripción y la barrera legal del 3 por ciento. Además indica quién se lleva el último escaño y por cuántos votos lo disputa otra candidatura. La captura es de una simulación con datos aleatorios.");

  // 8. Ayuntamientos
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Ayuntamientos y concejales", { placeholder: "title" });
  const b8 = await captura(s, "ayuntamiento-oviedo.jpg", MX, 1.6, 7.3, 4.5, "Captura ayuntamiento", "Ficha de un ayuntamiento con reparto de concejales");
  pie(s, "Simulación con datos aleatorios", b8.x, b8.y + b8.h + 0.2, b8.w);
  const xt = 8.4, wt = W - MX - xt;
  s.addText("78", { x: xt, y: 1.5, w: wt, h: 1.1, fontSize: 66, bold: true, color: C.accent3, margin: 0, isTextBox: true, objectName: "Cifra 78" });
  s.addText("concejos, cada uno con su ficha", { x: xt, y: 2.6, w: wt, h: 0.5, fontSize: 18, color: C.text2, bold: true, margin: 0, isTextBox: true, objectName: "Leyenda 78" });
  viñetas(s, [
    "Escrutinio municipal real de cada concejo, con sus candidaturas",
    "Concejales por D'Hondt con barrera del 5 %",
    "El voto autonómico del concejo, al lado",
  ], xt, 3.4, wt, 3.0, 16);
  s.addNotes("Cada uno de los 78 concejos tiene su ficha. El reparto de concejales sale del escrutinio municipal real que envía el interventor, no de una proyección del voto autonómico, y aplica la barrera del 5 por ciento. Junto a él se ve el voto autonómico del concejo.");

  // 9. Control
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Producto" });
  s.addText("Control de la jornada", { placeholder: "title" });
  const b9 = await captura(s, "mesas-oviedo.jpg", MX, 1.5, 6.1, 4.55, "Captura mesas", "Árbol de mesas con local, dirección y participación");
  pie(s, "Simulación con datos aleatorios", b9.x, b9.y + b9.h + 0.2, b9.w);
  const xr = 7.2, wr = W - MX - xr;
  viñetas(s, [
    [ "Árbol de mesas: ", "con constitución, cobertura e incidencias abiertas." ],
    [ "Pendientes: ", "qué mesas faltan (incluida la constitución), para llamar." ],
    [ "Edición bloqueante: ", "coordinación corrige un dato y lo fija." ],
    [ "Gestión de usuarios: ", "altas, mesas asignadas y claves temporales." ],
      ], xr, 1.5, wr, 2.9, 16);
  const b9b = await captura(s, "pendientes.jpg", xr, 4.55, wr, 1.7, "Captura pendientes", "Mesas pendientes por tipo de dato");
  pie(s, "Simulación con datos aleatorios", b9b.x, b9b.y + b9b.h + 0.15, b9b.w);
  s.addNotes("Coordinación no solo mira: controla. Ve el árbol de mesas con su local y dirección, y la lista de pendientes para llamar a quien falta. Puede corregir un dato y fijarlo, de forma que el interventor ya no lo sobrescriba, y gestiona los usuarios y las mesas asignadas. La foto del acta de cada escrutinio queda en el servidor central.");

  // 10. Fiabilidad
  pres.addSection({ title: "Confianza" });
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Confianza" });
  s.addText("Diseñado para la noche electoral", { placeholder: "title" });
  const fia = [
    ["capas", "Cola de mensajes (Kafka)", "El servidor responde al instante y absorbe el pico de 20 a 22 h sin bloquear a nadie."],
    ["orden", "Orden garantizado por mesa", "Los datos de una misma mesa se procesan en el orden en que llegaron."],
    ["escudo", "Sin duplicados ni pérdidas", "Identificador único, reintentos automáticos y cola de rechazados para revisar."],
    ["historial", "Historial completo", "Una corrección nunca borra el dato anterior: se guarda como versión nueva."],
    ["servidor", "Escala horizontal", "Más instancias reparten la carga: hasta 6 consumidores, ampliable antes de la jornada."],
  ];
  const fw = (CW - 2 * 0.3) / 3, fh = 2.35;
  fia.forEach(([i, t, d], n) => {
    let x, y, w;
    if (n < 3) { x = MX + n * (fw + 0.3); y = 1.5; w = fw; }
    else { w = (CW - 0.3) / 2; x = MX + (n - 3) * (w + 0.3); y = 1.5 + fh + 0.3; }
    tarjeta(s, x, y, w, fh, t);
    circuloIcono(s, ic[i], x + 0.3, y + 0.3, 0.8, C.accent2, t);
    s.addText(t, { x: x + 1.3, y: y + 0.3, w: w - 1.6, h: 0.8, fontSize: 20, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true, objectName: "Título " + t });
    s.addText(d, { x: x + 0.3, y: y + 1.25, w: w - 0.6, h: 1.0, fontSize: 15, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto " + t });
  });
  s.addNotes("La fiabilidad es lo que importa esa noche. Entre la recepción y la base de datos hay una cola de mensajes, Kafka, que absorbe el pico. Los datos de cada mesa se procesan en orden, no hay duplicados ni pérdidas y las correcciones se guardan como versiones. Si hace falta más capacidad, se añaden instancias. El recorrido de un dato: la app envía a la API de ingesta, que valida y responde con un 202; pasa por Kafka con la mesa como clave; los consumidores lo guardan en PostgreSQL y el panel lo recibe en directo. El móvil nunca habla con Kafka.");

  // Cifras
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Confianza" });
  s.addText("Probado a escala real", { placeholder: "title" });
  const cif = [
    ["1.443", "mesas oficiales", "Con sus locales y direcciones (BOPA núm. 197, 12-10-2026), en 78 concejos y 3 circunscripciones."],
    ["13.033", "peticiones", "1.443 interventores: constitución, documentos, incidencias, cuatro participaciones y dos escrutinios."],
    ["72 s", "sin errores", "La jornada completa, con PostgreSQL, en un equipo de 16 núcleos donde comparten máquina el simulador, Kafka y la base de datos."],
    ["46 ms", "mediana del panel", "Respuesta del panel durante la simulación en el servidor de prueba."],
  ];
  const kw = (CW - 3 * 0.3) / 4;
  cif.forEach(([n, u, d], i) => {
    const x = MX + i * (kw + 0.3), y = 1.6;
    tarjeta(s, x, y, kw, 4.2, n);
    s.addText(n, { x: x + 0.15, y: y + 0.3, w: kw - 0.3, h: 1.1, fontSize: 48, bold: true, color: C.accent3, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Cifra " + n });
    s.addText(u, { x: x + 0.2, y: y + 1.45, w: kw - 0.4, h: 0.5, fontSize: 18, bold: true, color: C.text2, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Unidad " + n });
    s.addText(d, { x: x + 0.25, y: y + 2.05, w: kw - 0.5, h: 2.0, fontSize: 14, color: C.text1, align: "center", valign: "top", margin: 0, isTextBox: true, objectName: "Leyenda " + n });
  });
  s.addText("Medida anterior, solo con participación y escrutinios (8.658 envíos): 72 s hasta tener las 1.443 mesas escrutadas en el panel, en un equipo de 4 núcleos; con la base de datos en memoria, 59 s.", {
    x: MX, y: 6.05, w: CW, h: 0.7, fontSize: 14, color: C.accent4, margin: 0, valign: "middle", isTextBox: true, objectName: "Nota cifras",
  });
  s.addNotes("No es una promesa, está medido. Simulamos la jornada completa con las 1.443 mesas oficiales y 1.443 interventores: 13.033 peticiones, entre constitución, documentos, incidencias, cuatro participaciones y dos escrutinios, en 72 segundos y sin errores. Es una prueba en un equipo de 16 núcleos donde conviven el simulador, Kafka y la base de datos. La medida anterior, solo con participación y escrutinios, fue de 8.658 envíos en 72 segundos en un equipo de 4 núcleos. El panel respondía con una mediana de 46 milisegundos.");

  // 13. Seguridad y tecnología
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Confianza" });
  s.addText("Seguridad y tecnología", { placeholder: "title" });
  const lw = 5.9;
  circuloIcono(s, ic.candado, MX, 1.5, 0.7, C.accent1, "Seguridad");
  s.addText("Protección de datos y acceso (RGPD)", { x: MX + 0.9, y: 1.5, w: lw - 0.9, h: 0.7, fontSize: 20, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true, objectName: "Cabecera seguridad" });
  viñetas(s, [
    "Cuatro perfiles: interventor, apoderado, coordinador de zona y coordinación central",
    "Datos personales mínimos; acceso por perfil y por zona",
    "Cada envío se autoriza en el servidor: nadie envía datos de una mesa ajena",
    "Contraseñas cifradas; claves temporales sin email ni SMS, con cambio obligatorio",
    "Fotos de actas sin salir a servicios de terceros ni a IA externa",
    "Historial auditable; usuarios desactivables al momento",
  ], MX, 2.45, lw, 4.3, 16);
  const tx = MX + lw + 0.5, tw = W - MX - tx;
  circuloIcono(s, ic.bd, tx, 1.5, 0.7, C.accent2, "Tecnología");
  s.addText("Tecnología abierta y estándar", { x: tx + 0.9, y: 1.5, w: tw - 0.9, h: 0.7, fontSize: 20, bold: true, color: C.text2, valign: "middle", margin: 0, isTextBox: true, objectName: "Cabecera tecnología" });
  const cel = (t, o = {}) => ({ text: t, options: { fontSize: 13, color: C.text1, valign: "middle", ...o } });
  const filas = [
    ["App móvil", "Angular 22 + Capacitor 8 (Android; web para iPhone), IndexedDB local"],
    ["Servidor", "Java 21, Spring Boot 4, Flyway"],
    ["Mensajería", "Apache Kafka (6 particiones por mesa, reintentos y cola de rechazados)"],
    ["Base de datos", "PostgreSQL"],
    ["Panel", "Angular 22, actualización en directo (SSE)"],
    ["Despliegue", "Docker Compose (contenedores estándar)"],
  ];
  const rows = [[
    { text: "Capa", options: { bold: true, fontSize: 14, color: C.background1, fill: { color: C.accent1 }, valign: "middle" } },
    { text: "Tecnología", options: { bold: true, fontSize: 14, color: C.background1, fill: { color: C.accent1 }, valign: "middle" } },
  ]].concat(filas.map(([a, b], i) => [
    cel(a, { bold: true, fill: { color: i % 2 ? C.background2 : C.background1 } }),
    cel(b, { fill: { color: i % 2 ? C.background2 : C.background1 } }),
  ]));
  s.addTable(rows, { x: tx, y: 2.45, w: tw, colW: [1.5, tw - 1.5], rowH: 0.52, border: { type: "solid", color: C.accent6, pt: 0.5 }, margin: [0.04, 0.1, 0.04, 0.1], objectName: "Tabla tecnología" });
  s.addText("Sin dependencia de un proveedor concreto.", { x: tx, y: 6.45, w: tw, h: 0.35, fontSize: 14, italic: true, color: C.accent1, margin: 0, isTextBox: true, objectName: "Nota tecnología" });
  s.addNotes("Hay cuatro perfiles: interventor, apoderado, coordinador de zona y coordinación central, con datos personales mínimos y acceso por perfil y por zona. Cada envío se autoriza en el servidor. Las contraseñas van cifradas, las claves temporales no se envían por email ni SMS y obligan a cambiarlas, las fotos de actas no salen a servicios de terceros ni a inteligencia artificial externa y el historial es auditable. En tecnología usamos piezas abiertas y estándar, sin depender de un proveedor concreto.");

  // 14. Implantación y modalidades
  pres.addSection({ title: "Cierre" });
  s = pres.addSlide({ masterName: "CONTENIDO", sectionTitle: "Cierre" });
  s.addText("Implantación y modalidades", { placeholder: "title" });
  const pasos = [
    ["Carga de datos", "Mesas, locales y censo; candidaturas autonómicas y municipales; zonas."],
    ["Usuarios", "Alta de interventores, apoderados y coordinadores de zona; asignación de mesas."],
    ["Ensayo general", "Simulación completa de la jornada y formación."],
    ["Jornada electoral", "Seguimiento en directo y soporte técnico."],
    ["Cierre", "Conservación de datos, actas, documentos e historial de envíos."],
  ];
  const sw = (CW - 4 * 0.2) / 5;
  pasos.forEach(([t, d], n) => {
    const x = MX + n * (sw + 0.2), y = 1.45;
    tarjeta(s, x, y, sw, 2.55, t);
    s.addShape(pres.ShapeType.ellipse, { x: x + 0.2, y: y + 0.2, w: 0.55, h: 0.55, fill: { color: C.accent3 }, line: { color: C.accent3, width: 0 }, objectName: "Número " + (n + 1) });
    s.addText(String(n + 1), { x: x + 0.2, y: y + 0.2, w: 0.55, h: 0.55, fontSize: 18, bold: true, color: C.background1, align: "center", valign: "middle", margin: 0, isTextBox: true, objectName: "Cifra paso " + (n + 1) });
    s.addText(t, { x: x + 0.2, y: y + 0.9, w: sw - 0.4, h: 0.45, fontSize: 16, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: "Título paso " + (n + 1) });
    s.addText(d, { x: x + 0.2, y: y + 1.4, w: sw - 0.4, h: 1.05, fontSize: 13, color: C.text1, valign: "top", margin: 0, isTextBox: true, objectName: "Texto paso " + (n + 1) });
  });
  s.addText("Modalidades (a concretar)", { x: MX, y: 4.3, w: CW, h: 0.45, fontSize: 20, bold: true, color: C.text2, margin: 0, isTextBox: true, objectName: "Cabecera modalidades" });
  const mods = [
    "Licencia de uso por proceso electoral",
    "Puesta en marcha y configuración para cada proceso",
    "Soporte durante el ensayo y la jornada electoral",
    "Adaptación a otros procesos: mesas y candidaturas se cargan desde ficheros",
  ];
  const mw = (CW - 0.4) / 2;
  mods.forEach((t, n) => {
    const x = MX + (n % 2) * (mw + 0.4), y = 4.85 + Math.floor(n / 2) * 0.8;
    s.addImage({ data: iconoChk, x, y: y + 0.1, w: 0.4, h: 0.4, altText: "Sí", objectName: "Marca " + (n + 1) });
    s.addText(t, { x: x + 0.55, y, w: mw - 0.55, h: 0.6, fontSize: 15, color: C.text1, valign: "middle", margin: 0, isTextBox: true, objectName: "Modalidad " + (n + 1) });
  });
  s.addText("Condiciones: a consultar.", { x: MX, y: 6.5, w: CW, h: 0.4, fontSize: 16, bold: true, italic: true, color: C.accent3, margin: 0, isTextBox: true, objectName: "Condiciones" });
  s.addNotes("La implantación se hace en cinco pasos: carga de datos, alta de usuarios, ensayo general con simulación y formación, jornada electoral con soporte y cierre con conservación de datos y actas. Las modalidades se concretan con cada cliente: licencia por proceso electoral, puesta en marcha y soporte. Condiciones, a consultar.");

  // 15. Cierre
  s = pres.addSlide({ masterName: "CIERRE", sectionTitle: "Cierre" });
  s.addText("Los datos de cada mesa, en directo y sin errores, la misma noche electoral.", { placeholder: "title" });
  s.addText("Contacto: Ramon Sobrino Llorca · ramonsobrinollorca@gmail.com · 676 533 630", { placeholder: "contacto" });
  s.addNotes("Cerramos con la idea central: los datos de cada mesa, en directo y sin errores, la misma noche electoral. Proponemos un ensayo general con su equipo para verlo funcionando. Dejamos el contacto para cualquier consulta.");

  await pres.writeFile({ fileName: SALIDA });
  await applyTheme(SALIDA, THEME);
  console.log("Generado:", SALIDA);
}

construir().catch((e) => { console.error(e); process.exit(1); });
