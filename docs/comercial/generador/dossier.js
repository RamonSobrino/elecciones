// Generador del dossier comercial. Ejecutar desde la raíz del repo:
//   node docs/comercial/generador/dossier.js
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, BorderStyle, Header, Footer, PageNumber, LevelFormat, VerticalAlign, HeightRule,
} = require('docx');

const BASE = __dirname;
const IMG = path.join(BASE, '..', 'imagenes');
const OUT = path.join(BASE, '..', 'dossier-comercial.docx');

const NOCHE = '14213D', ACERO = '1F4E79', VERDE = '0F766E', AMBAR = 'D97706',
  GRIS = 'F3F5F8', TEXTO = '1F2937', MEDIO = '6B7280';
const FONT = 'Calibri';
const CM = 567; // DXA por cm
const ANCHO = Math.round(16.6 * CM); // 9412

const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const noBorders = { top: none, bottom: none, left: none, right: none };
const thin = { style: BorderStyle.SINGLE, size: 4, color: 'D1D5DB' };
const thinBorders = { top: thin, bottom: thin, left: thin, right: thin };

const run = (t, o = {}) => new TextRun({ text: t, font: FONT, color: TEXTO, ...o });

// Texto con **negrita** en línea
function runs(texto, o = {}) {
  return texto.split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p =>
    p.startsWith('**') ? run(p.slice(2, -2), { bold: true, ...o }) : run(p, o));
}
const P = (texto, o = {}) => new Paragraph({
  spacing: { after: 120, line: 276 }, children: runs(texto), ...o,
});
const B = texto => new Paragraph({
  numbering: { reference: 'vinetas', level: 0 }, spacing: { after: 70, line: 270 }, children: runs(texto),
});
const N = (texto, ref = 'numeros') => new Paragraph({
  numbering: { reference: ref, level: 0 }, spacing: { after: 70, line: 270 }, children: runs(texto),
});
const H1 = t => new Paragraph({
  heading: 'Heading1', pageBreakBefore: false, children: [new TextRun({ text: t, font: FONT })],
});
const H2 = t => new Paragraph({ heading: 'Heading2', children: [new TextRun({ text: t, font: FONT })] });
const salto = () => new Paragraph({ children: [new (require('docx').PageBreak)()] });

function cm2px(cm) { return Math.round(cm * 37.795); }
function figura(archivo, anchoCm, pxW, pxH, n, pie, extra = {}) {
  const w = cm2px(anchoCm), h = Math.round(w * pxH / pxW);
  return [
    new Paragraph({
      alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 60 },
      children: [new ImageRun({
        type: 'jpg', data: fs.readFileSync(path.join(IMG, archivo)), transformation: { width: w, height: h },
        altText: { title: `Figura ${n}`, description: pie, name: archivo },
      })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER, spacing: { after: 200 },
      children: [run(`Figura ${n}. ${pie} (simulación con datos aleatorios)`, { italics: true, size: 18, color: MEDIO })],
    }),
  ];
}

function celda(texto, ancho, o = {}) {
  const { cab, fila, bold, color, align } = o;
  return new TableCell({
    width: { size: ancho, type: WidthType.DXA }, borders: thinBorders, verticalAlign: VerticalAlign.CENTER,
    shading: { type: ShadingType.CLEAR, fill: cab ? NOCHE : (fila % 2 === 1 ? GRIS : 'FFFFFF'), color: 'auto' },
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    children: [new Paragraph({
      alignment: align, spacing: { after: 0 },
      children: runs(texto, { size: 20, bold: cab || bold, color: cab ? 'FFFFFF' : (color || TEXTO) }),
    })],
  });
}
function tabla(cabeceras, filas, anchos) {
  const suma = anchos.reduce((a, b) => a + b, 0);
  return new Table({
    width: { size: suma, type: WidthType.DXA }, columnWidths: anchos,
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: cabeceras.map((c, i) => celda(c, anchos[i], { cab: true })) }),
      ...filas.map((f, r) => new TableRow({ cantSplit: true, children: f.map((c, i) => celda(c, anchos[i], { fila: r, bold: i === 0 })) })),
    ],
  });
}
const espacio = (after = 160) => new Paragraph({ spacing: { after }, children: [] });

// Diagrama de flujo (tabla de una fila)
function flujo(pasos, colores) {
  const flecha = 360;
  const cw = Math.floor((ANCHO - flecha * (pasos.length - 1)) / pasos.length);
  const anchos = [], celdas = [];
  pasos.forEach((p, i) => {
    anchos.push(cw);
    celdas.push(new TableCell({
      width: { size: cw, type: WidthType.DXA }, borders: noBorders, verticalAlign: VerticalAlign.CENTER,
      shading: { type: ShadingType.CLEAR, fill: colores[i], color: 'auto' },
      margins: { top: 120, bottom: 120, left: 50, right: 50 },
      children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 },
        children: [run(p, { bold: true, size: 19, color: 'FFFFFF' })] })],
    }));
    if (i < pasos.length - 1) {
      anchos.push(flecha);
      celdas.push(new TableCell({
        width: { size: flecha, type: WidthType.DXA }, borders: noBorders, verticalAlign: VerticalAlign.CENTER,
        margins: { top: 0, bottom: 0, left: 0, right: 0 },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 },
          children: [run('→', { bold: true, size: 26, color: AMBAR })] })],
      }));
    }
  });
  const total = anchos.reduce((a, b) => a + b, 0);
  return new Table({ width: { size: total, type: WidthType.DXA }, columnWidths: anchos, rows: [new TableRow({ children: celdas })] });
}

// Recuadro de cifras
function cifras(items) {
  const cw = Math.floor(ANCHO / items.length);
  const ws = items.map(() => cw);
  return new Table({
    width: { size: cw * items.length, type: WidthType.DXA }, columnWidths: ws,
    rows: [new TableRow({ children: items.map(([num, txt]) => new TableCell({
      width: { size: cw, type: WidthType.DXA },
      borders: { top: { style: BorderStyle.SINGLE, size: 18, color: AMBAR }, bottom: thin, left: none, right: none },
      shading: { type: ShadingType.CLEAR, fill: GRIS, color: 'auto' },
      margins: { top: 140, bottom: 140, left: 100, right: 100 },
      children: [
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 40 }, children: [run(num, { bold: true, size: 40, color: AMBAR })] }),
        new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 0 }, children: [run(txt, { size: 18, color: TEXTO })] }),
      ],
    })) })],
  });
}

// ---------- PORTADA ----------
const banda = (alto, color) => new Table({
  width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
  rows: [new TableRow({ height: { value: alto, rule: HeightRule.EXACT }, children: [new TableCell({
    width: { size: ANCHO, type: WidthType.DXA }, borders: noBorders,
    shading: { type: ShadingType.CLEAR, fill: color, color: 'auto' }, children: [new Paragraph({ children: [] })],
  })] })],
});
const portada = [
  banda(1100, NOCHE),
  banda(160, VERDE),
  new Paragraph({ spacing: { before: 4400, after: 120 }, children: [run('Interventores', { bold: true, size: 88, color: NOCHE })] }),
  new Paragraph({ spacing: { after: 360 }, children: [run('Asturias', { bold: true, size: 88, color: VERDE })] }),
  new Paragraph({ spacing: { after: 360 }, border: { left: { style: BorderStyle.SINGLE, size: 24, color: AMBAR, space: 10 } },
    children: [run('Los datos de cada mesa, en directo y sin errores, la misma noche electoral.', { italics: true, size: 30, color: TEXTO })] }),
  new Paragraph({ spacing: { before: 600, after: 80 }, children: [run('Elecciones autonómicas y municipales · Asturias', { size: 26, color: ACERO, bold: true })] }),
  new Paragraph({ spacing: { after: 80 }, children: [run('Dossier de presentación · diciembre de 2026', { size: 24, color: MEDIO })] }),
  new Paragraph({ spacing: { before: 2400 }, children: [] }),
  banda(160, AMBAR),
  banda(500, NOCHE),
];

// ---------- IMÁGENES (proporción real leída de la cabecera JPEG, sin deformar) ----------
function dimJpg(archivo) {
  const b = fs.readFileSync(path.join(IMG, archivo));
  let i = 2;
  while (i < b.length) {
    if (b[i] !== 0xFF) { i++; continue; }
    const m = b[i + 1];
    if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('JPEG sin dimensiones: ' + archivo);
}
let nFig = 0;
const SIM = 'simulación con datos aleatorios';
function imagen(archivo, anchoCm, n, pie) {
  const d = dimJpg(archivo), w = cm2px(anchoCm), h = Math.round(w * d.h / d.w);
  return new ImageRun({
    type: 'jpg', data: fs.readFileSync(path.join(IMG, archivo)), transformation: { width: w, height: h },
    altText: { title: `Figura ${n}`, description: pie, name: archivo },
  });
}
const leyenda = (n, pie, suf = SIM) => new Paragraph({
  alignment: AlignmentType.CENTER, spacing: { after: 120 },
  children: [run(`Figura ${n}. ${pie} (${suf})`, { italics: true, size: 18, color: MEDIO })],
});
function fig(archivo, anchoCm, pie, suf = SIM) {
  const n = ++nFig;
  return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 80, after: 40 }, children: [imagen(archivo, anchoCm, n, pie)] }),
    leyenda(n, pie, suf),
  ];
}
// Varias figuras en fila (cada una con su pie), alineadas arriba
function filaFiguras(items, suf = SIM) {
  const cw = Math.floor(ANCHO / items.length);
  return new Table({
    width: { size: cw * items.length, type: WidthType.DXA }, columnWidths: items.map(() => cw),
    rows: [new TableRow({ cantSplit: true, children: items.map(([archivo, ancho, pie]) => {
      const n = ++nFig;
      return new TableCell({
        width: { size: cw, type: WidthType.DXA }, borders: noBorders, verticalAlign: VerticalAlign.TOP,
        margins: { top: 0, bottom: 0, left: 80, right: 80 },
        children: [
          new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 40, after: 40 }, children: [imagen(archivo, ancho, n, pie)] }),
          leyenda(n, pie, suf),
        ],
      });
    }) })],
  });
}

// Tarjetas numeradas (2 columnas) para "Por qué elegir"
function razones(items) {
  const cw = Math.floor(ANCHO / 2);
  const filas = [];
  for (let i = 0; i < items.length; i += 2) {
    filas.push(new TableRow({ cantSplit: true, children: items.slice(i, i + 2).map(([t, d], k) => new TableCell({
      width: { size: cw, type: WidthType.DXA },
      borders: { top: { style: BorderStyle.SINGLE, size: 18, color: i + k === 0 || true ? VERDE : AMBAR }, bottom: thin,
        left: { style: BorderStyle.SINGLE, size: 12, color: 'FFFFFF' }, right: { style: BorderStyle.SINGLE, size: 12, color: 'FFFFFF' } },
      shading: { type: ShadingType.CLEAR, fill: GRIS, color: 'auto' },
      margins: { top: 110, bottom: 110, left: 150, right: 150 },
      children: [
        new Paragraph({ spacing: { after: 50 }, children: [run(`${i + k + 1}  `, { bold: true, size: 30, color: AMBAR }), run(t, { bold: true, size: 22, color: NOCHE })] }),
        new Paragraph({ spacing: { after: 0, line: 260 }, children: runs(d, { size: 20 }) }),
      ],
    })) }));
  }
  return new Table({ width: { size: cw * 2, type: WidthType.DXA }, columnWidths: [cw, cw], rows: filas });
}

// ---------- CONTENIDO ----------
const indiceTitulos = ['Resumen ejecutivo', '1. El problema', '2. La solución', '3. Por qué elegir Interventores Asturias',
  '4. Cómo funciona la jornada', '5. Seguimiento de la jornada', '6. App del interventor y del apoderado',
  '7. Panel de coordinación', '8. Así se ve', '9. Fiabilidad: diseñado para la noche electoral', '10. Probado a escala real',
  '11. Seguridad y protección de datos', '12. Tecnología', '13. Implantación', '14. Modalidades (a concretar)'];
const indice = [
  H1('Índice'),
  ...indiceTitulos.map(t => new Paragraph({ spacing: { after: 40 }, indent: { left: 200 }, children: [run(t, { size: 21 })] })),
];

const resumen = [
  H1('Resumen ejecutivo'),
  P('**El problema.** La noche electoral, los datos de las mesas llegan a la sede por llamadas, mensajes y hojas que alguien vuelve a teclear. El resultado es retraso, errores de copia y puntos ciegos sobre qué mesas faltan, justo cuando entre las 20 y las 22 h llegan a la vez los escrutinios de todas las mesas.'),
  P('**La solución.** Interventores Asturias une una app móvil para interventores y apoderados, un servidor central que valida cada dato y un panel de coordinación que se actualiza solo. Cada mesa confirma su constitución, avisa de incidencias y envía su participación y sus dos escrutinios, con foto del acta, aunque no haya cobertura. Coordinación central y coordinadores por zona lo ven en directo.'),
  espacio(80),
  cifras([['1.443', 'mesas oficiales simuladas'], ['13.033', 'peticiones en la jornada completa'], ['72 s', 'sin errores'], ['18', 'zonas, con coordinador propio']]),
  espacio(100),
  P('Cifras medidas en la simulación de la jornada completa, con 1.443 interventores (véase la sección 10).'),
];

const s1 = [
  H1('1. El problema'),
  P('La noche electoral, los datos de las mesas llegan a la sede por llamadas, mensajes y hojas que alguien vuelve a teclear. Eso supone:'),
  B('**Retraso**: la coordinación ve los resultados tarde y por partes.'),
  B('**Errores**: cifras mal copiadas, sumas que no cuadran, mesas contadas dos veces.'),
  B('**Puntos ciegos**: no se sabe qué mesas faltan, cuáles no se han constituido ni a quién llamar.'),
  B('**Picos imposibles**: entre las 20 y las 22 h llegan a la vez los escrutinios de todas las mesas.'),
];

const s2 = [
  H1('2. La solución'),
  P('Una app móvil para interventores y apoderados, un servidor central que valida cada dato y un panel de coordinación que se actualiza solo, con coordinadores por zona para repartir el seguimiento. Son tres piezas:'),
  N('**App del interventor** (Android; iPhone desde el navegador): confirma la constitución de la mesa, avisa de incidencias y envía la participación y los escrutinios, con foto del acta. Funciona sin cobertura.'),
  N('**Servidor central**: comprueba cada envío, evita duplicados y guarda el historial de correcciones.'),
  N('**Panel de coordinación** (web): resultados en directo, escaños y concejales, seguimiento de la jornada (constitución, incidencias, cobertura, participación y documentos), mesas pendientes y gestión de usuarios.'),
];

// Sección destacada: banda de título oscura
const s3 = [
  new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA },
      borders: { top: none, left: none, right: none, bottom: { style: BorderStyle.SINGLE, size: 24, color: AMBAR } },
      shading: { type: ShadingType.CLEAR, fill: NOCHE, color: 'auto' }, margins: { top: 220, bottom: 220, left: 300, right: 300 },
      children: [
        new Paragraph({ spacing: { after: 60 }, children: [run('3. Por qué elegir Interventores Asturias', { bold: true, size: 36, color: 'FFFFFF' })] }),
        new Paragraph({ spacing: { after: 0 }, children: [run('Para un partido o agrupación que quiere sus datos la misma noche.', { italics: true, size: 24, color: 'CBD5E1' })] }),
      ],
    })] })],
  }),
  espacio(160),
  razones([
    ['Especialista en la noche electoral', 'No es un CRM genérico de campaña. Está hecho para una sola cosa: que cada mesa informe y coordinación lo vea al momento.'],
    ['Datos validados en origen', 'Los votantes no superan el censo. Las sumas cuadran antes de enviar. No hay duplicados. Cada corrección queda en el historial y coordinación puede fijar el dato.'],
    ['Escaños en directo', 'D\'Hondt autonómico por circunscripción con barrera del 3 % y concejales por ayuntamiento con la del 5 %. Sin esperar a nadie.'],
    ['Dos escrutinios por mesa', 'Autonómico y municipal, en elecciones concurrentes. Cada concejo con sus propias candidaturas.'],
    ['Funciona sin cobertura', 'El envío se guarda en el móvil y se reenvía solo al recuperar señal. Nada se pierde.'],
    ['Probado a escala real', 'Simulación con las 1.443 mesas oficiales y 1.443 interventores: 13.033 peticiones en 72 s, sin errores.'],
    ['Protección de datos sólida (RGPD)', 'Datos personales mínimos. Acceso por perfil y por zona. Contraseñas cifradas. Claves temporales sin email ni SMS. Las fotos de actas no salen a servicios de terceros ni a IA externa. Historial auditable. Usuarios desactivables al momento.'],
    ['Organización territorial real', 'Las 18 zonas de las Juntas Electorales de Zona de Asturias y un coordinador por zona, que ve solo lo suyo.'],
  ]),
];

const s4 = [
  H1('4. Cómo funciona la jornada'),
  P('A lo largo del día cada mesa informa en cuatro momentos, y coordinación ve en cada uno el estado de toda Asturias.'),
  tabla(['Momento', 'Qué envía el interventor', 'Qué ve coordinación'], [
    ['8:00-9:30', 'Confirma si la mesa se ha constituido (hora, observaciones y foto del acta de constitución)', 'Mesas constituidas, no constituidas y sin dato, por zona, concejo y mesa'],
    ['12:00, 14:00, 16:00, 18:00', 'Votantes de su mesa (participación, común a autonómicas y municipales)', 'Participación por hora en Asturias, circunscripción, concejo y mesa, comparada con 2023; mesas que aún no han informado'],
    ['Tras el cierre (pico 20-22 h)', 'Escrutinio autonómico y escrutinio municipal: votos de cada candidatura, blancos y nulos, con foto del acta', 'Hemiciclo y D\'Hondt por circunscripción, concejales por ayuntamiento, pendientes'],
    ['En cualquier momento', 'Incidencias (categoría, gravedad, descripción y fotos) y correcciones (quedan como nueva versión)', 'Incidencias en directo con su estado; el último dato válido; coordinación puede fijar un dato'],
  ], [2200, 3500, 3712]),
  espacio(),
];

const s5 = [
  H1('5. Seguimiento de la jornada'),
  P('Además de los resultados, coordinación sigue cómo va la jornada mesa a mesa.'),
  B('**Coordinadores por zona.** 18 zonas predefinidas según las Juntas Electorales de Zona de Asturias, editables desde el panel. Cada coordinador de zona ve y gestiona solo sus mesas, usuarios, incidencias y documentos.'),
  B('**Confirmación de mesa constituida.** Por la mañana, el interventor confirma desde el móvil si la mesa se ha constituido y a qué hora. Coordinación ve cuántas faltan.'),
  B('**Incidencias en directo.** El interventor avisa desde el móvil; coordinación las ve al momento, las pasa de abierta a en gestión y a resuelta, y responde con una nota que el interventor lee en su móvil.'),
  B('**Participación comparada con 2023.** Cada hora frente a las Autonómicas 2023 a la misma hora: las 14 y 18 h frente al avance oficial de toda Asturias y el cierre por concejo.'),
  B('**Semáforo de cobertura.** Marca las mesas sin interventor ni apoderado, las cubiertas solo por un apoderado y las que tienen un interventor que aún no ha entrado en la app, con nombre y teléfono para llamar.'),
  B('**Documentos.** Actas de escrutinio y de constitución, fotos de incidencias y otros papeles de la mesa, visibles para la coordinación central y la de zona.'),
  ...fig('jornada.jpg', 15.2, 'Pestaña Jornada: constitución de mesas, cobertura, incidencias y participación frente a Autonómicas 2023'),
];

const s6 = [
  H1('6. App del interventor y del apoderado'),
  B('Entra con usuario y contraseña; ve **su mesa** (el apoderado, todas las de sus concejos).'),
  B('**Constitución de la mesa**: confirma si se ha constituido, la hora y observaciones, con foto opcional del acta.'),
  B('**Incidencias** y **otros documentos**: avisa a coordinación, consulta la respuesta y sube fotos de cualquier otro papel de la mesa.'),
  B('Formularios de participación (12, 14, 16 y 18 h) y de los **dos escrutinios** (autonómico y municipal, con las candidaturas propias de cada concejo).'),
  B('**Foto del acta original** en cada escrutinio, enviada al servidor central junto con los datos.'),
  B('**Sin cobertura no se pierde nada**: cada envío se guarda primero en el móvil y se reenvía solo al recuperar señal. Un identificador único evita duplicados.'),
  B('Ve el estado de cada envío (aceptado, guardado o rechazado, con el motivo) y comprueba los datos antes de enviar: votantes no superan el censo; candidaturas + blancos + nulos = votantes.'),
  B('APK para Android; en iPhone funciona desde el navegador, sin pasar por la App Store.'),
];

const anchoTexto = 6700, anchoImg = ANCHO - anchoTexto;
const movilW = cm2px(4.6), movilH = Math.round(movilW * 1330 / 390);
const s7Izq = [
  H1('7. Panel de coordinación'),
  P('El panel es una página web que se actualiza sola, sin recargar. Reúne en una pantalla lo que la coordinación necesita para seguir la noche.'),
  B('**Jornada**: constitución, cobertura, incidencias y participación frente a 2023.'),
  B('Cabecera con el porcentaje escrutado (autonómico y municipal) y la participación a cada hora.'),
  B('**Hemiciclo de 45 escaños** y reparto D\'Hondt por circunscripción (Central 34, Occidental 6, Oriental 5) con la barrera legal del 3 %; indica el último escaño y qué candidatura lo disputa y por cuántos votos.'),
  ...(() => { const n = ++nFig; return [
    new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120, after: 40 }, children: [imagen('panel-resultados.jpg', 8.4, n, 'Resultados en directo')] }),
    leyenda(n, 'Resultados en directo: hemiciclo y reparto por circunscripción')]; })(),
];
const s7Der = (() => { const n = ++nFig; return [
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 40 }, children: [imagen('movil-panel.jpg', 4.6, n, 'Panel de coordinación visto desde el móvil')] }),
  leyenda(n, 'El panel en el móvil')]; })();
const s7 = [
  new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [anchoTexto, anchoImg],
    rows: [new TableRow({ children: [
      new TableCell({ width: { size: anchoTexto, type: WidthType.DXA }, borders: noBorders, margins: { top: 0, bottom: 0, left: 0, right: 200 }, children: s7Izq }),
      new TableCell({ width: { size: anchoImg, type: WidthType.DXA }, borders: noBorders, verticalAlign: VerticalAlign.TOP, margins: { top: 0, bottom: 0, left: 100, right: 0 }, children: s7Der }),
    ] })],
  }),
  espacio(100),
  B('**Ayuntamientos**: ficha de cada uno de los 78 concejos con el escrutinio municipal real y el reparto de concejales (barrera del 5 %), más el voto autonómico del concejo.'),
  B('**Mesas**: árbol circunscripción > concejo > mesa, con local, dirección, constitución, cobertura, incidencias abiertas, participación por hora y los dos escrutinios.'),
  B('**Pendientes**: qué mesas faltan por cada tipo de dato (incluida la constitución) y en qué concejos, para llamar a quien corresponda.'),
  B('**Incidencias**, **Documentos** y **Zonas**: lista en directo, cuadrícula con visor y las 18 Juntas Electorales de Zona.'),
  B('**Edición por coordinación**: corrige un dato y lo deja fijado; el interventor ya no puede sobrescribirlo.'),
  B('**Gestión de usuarios**: alta de interventores, apoderados y coordinadores de zona, con claves temporales de cambio obligatorio. El coordinador de zona ve el resumen y los concejales de su zona; el hemiciclo es de toda Asturias.'),
];

const s8 = [
  H1('8. Así se ve'),
  P('Capturas de una simulación, con datos aleatorios y usuarios de prueba. Arriba, la app del interventor; después, el panel en el navegador.'),
  ...fig('movil-pantallas.jpg', 13.6, 'La app del interventor: Mi mesa, constitución de la mesa con foto del acta, incidencias con la respuesta de coordinación y otros documentos', 'simulación'),
  filaFiguras([
    ['movil-constitucion.jpg', 4.4, 'El interventor confirma la constitución a las 09:28 y adjunta la foto del acta'],
    ['movil-incidencia.jpg', 3.8, 'Nueva incidencia: categoría, gravedad, descripción y foto'],
  ], 'simulación'),
  ...fig('incidencias.jpg', 15.2, 'Incidencias en directo: aviso de abiertas de gravedad alta, filtros, estado y fotos'),
  ...fig('documentos.jpg', 15.2, 'Documentos: actas de constitución, otros papeles y fotos de incidencias de todas las mesas'),
  ...fig('zonas.jpg', 12.5, 'Zonas: las 18 Juntas Electorales de Zona con sus concejos y coordinador'),
];

const s9 = [
  H1('9. Fiabilidad: diseñado para la noche electoral'),
  P('Cada envío recorre un camino pensado para no bloquear a nadie en el pico de las 20 a las 22 h:'),
  flujo(['App móvil', 'API de ingesta', 'Kafka', 'Consumidores', 'PostgreSQL', 'Panel en directo'],
    [VERDE, ACERO, NOCHE, ACERO, NOCHE, VERDE]),
  espacio(160),
  B('**Cola de mensajes (Kafka)** entre la recepción y la base de datos: el servidor responde al instante y absorbe el pico de 20 a 22 h sin bloquear a nadie.'),
  B('**Orden garantizado por mesa**: los datos de una misma mesa se procesan en el orden en que llegaron.'),
  B('**Sin duplicados** (identificador único por envío) y **sin pérdidas** (reintentos automáticos y cola de rechazados para revisar).'),
  B('**Historial completo**: una corrección nunca borra el dato anterior; se guarda como versión nueva.'),
  B('**Escala horizontal**: más instancias del servidor reparten la carga (hasta 6 consumidores con la configuración actual, ampliable antes de la jornada).'),
];

const s10 = [
  H1('10. Probado a escala real'),
  cifras([['1.443', 'mesas oficiales'], ['78', 'concejos'], ['13.033', 'peticiones simuladas'], ['72 s', 'sin errores']]),
  espacio(140),
  B('**1.443 mesas** y sus locales y direcciones oficiales (BOPA núm. 197, 12-10-2026), **78 concejos** y **3 circunscripciones**.'),
  B('Simulación de la **jornada completa**: **1.443 interventores** y **13.033 peticiones** (constitución, documentos, incidencias, cuatro participaciones y dos escrutinios) en **72 segundos**, **sin errores**. Con PostgreSQL, en un equipo de 16 núcleos donde comparten máquina el simulador, Kafka y la base de datos.'),
  B('Con coordinación atendiendo las incidencias durante la simulación: 60 incidencias, 30 fotos de incidencia, 128 de constitución y 24 de otros documentos.'),
  B('Medida anterior, solo con participación y escrutinios (8.658 envíos): 72 segundos hasta tener las 1.443 mesas escrutadas en el panel, con PostgreSQL y tres paneles abiertos, en un equipo de 4 núcleos (59 s con base de datos en memoria).'),
  B('El panel responde con una mediana de **46 ms** durante la simulación en el servidor de prueba.'),
];

const s11 = [
  H1('11. Seguridad y protección de datos'),
  B('Cuatro perfiles: **interventor** (como mucho una mesa), **apoderado** (los concejos que tenga asignados), **coordinador de zona** (las zonas que tenga asignadas) y **coordinación central**.'),
  B('Cada envío se autoriza en el servidor: nadie puede enviar datos de una mesa que no le corresponde, y un coordinador de zona no accede a nada fuera de su zona.'),
  B('**Datos personales mínimos** y acceso por perfil y por zona.'),
  B('Contraseñas cifradas (BCrypt); claves temporales que solo se muestran a coordinación, sin email ni SMS, y cambio obligatorio al entrar.'),
  B('Las fotos de actas y documentos se guardan en el servidor propio: no salen a servicios de terceros ni a IA externa.'),
  B('Historial auditable: nada se borra ni se sobrescribe. Usuarios desactivables al momento.'),
  B('Acceso por HTTPS o por red local; ninguna clave en el código.'),
];

const s12 = [
  H1('12. Tecnología'),
  tabla(['Capa', 'Tecnología'], [
    ['App móvil', 'Angular 22 + Capacitor 8 (Android; web para iPhone), almacenamiento local IndexedDB'],
    ['Servidor', 'Java 21, Spring Boot 4, Flyway'],
    ['Mensajería', 'Apache Kafka (6 particiones por código de mesa, reintentos y cola de rechazados)'],
    ['Base de datos', 'PostgreSQL'],
    ['Panel', 'Angular 22, actualización en directo (SSE)'],
    ['Despliegue', 'Docker Compose (contenedores estándar)'],
  ], [2200, 7212]),
  espacio(100),
  P('Tecnologías abiertas y estándar, sin dependencia de un proveedor concreto.'),
];

const s13 = [
  H1('13. Implantación'),
  N('**Carga de datos**: mesas, locales y censo desde el fichero oficial; candidaturas autonómicas y municipales; zonas.', 'numeros2'),
  N('**Usuarios**: alta de interventores, apoderados y coordinadores de zona desde el panel y asignación de mesas.', 'numeros2'),
  N('**Ensayo general**: simulación completa de la jornada y formación de interventores.', 'numeros2'),
  N('**Jornada electoral**: seguimiento en directo y soporte técnico.', 'numeros2'),
  N('**Cierre**: conservación de los datos, las actas, los documentos y el historial de envíos.', 'numeros2'),
];

const s14 = [
  H1('14. Modalidades (a concretar)'),
  B('Licencia de uso por proceso electoral.'),
  B('Puesta en marcha y configuración para cada proceso.'),
  B('Soporte durante el ensayo y la jornada electoral.'),
  B('Adaptación a otros procesos (los datos de mesas y candidaturas se cargan desde ficheros).'),
  espacio(200),
  new Table({
    width: { size: ANCHO, type: WidthType.DXA }, columnWidths: [ANCHO],
    rows: [new TableRow({ children: [new TableCell({
      width: { size: ANCHO, type: WidthType.DXA }, borders: noBorders,
      shading: { type: ShadingType.CLEAR, fill: NOCHE, color: 'auto' }, margins: { top: 240, bottom: 240, left: 300, right: 300 },
      children: [
        new Paragraph({ spacing: { after: 100 }, children: [run('Condiciones: a consultar.', { bold: true, size: 26, color: 'FFFFFF' })] }),
        new Paragraph({ spacing: { after: 0 }, children: [run('Contacto: ', { bold: true, size: 22, color: 'FFFFFF' }), run('Ramon Sobrino Llorca · ramonsobrinollorca@gmail.com · 676 533 630', { size: 22, color: 'FFFFFF' })] }),
      ],
    })] })],
  }),
];

const pb = () => new Paragraph({ children: [new (require('docx').PageBreak)()] });

const h = (size, color, before, after) => ({
  run: { font: FONT, size, bold: true, color },
  paragraph: { spacing: { before, after }, keepNext: true, keepLines: true },
});

const doc = new Document({
  creator: 'Interventores Asturias', title: 'Interventores Asturias - Dossier comercial',
  styles: {
    default: { document: { run: { font: FONT, size: 22, color: TEXTO } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...h(32, NOCHE, 320, 140),
        paragraph: { spacing: { before: 320, after: 140 }, keepNext: true, keepLines: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: VERDE, space: 3 } } } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true, ...h(26, VERDE, 200, 100),
        paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 1 } },
    ],
  },
  numbering: { config: [
    { reference: 'vinetas', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 400, hanging: 260 } }, run: { color: VERDE } } }] },
    { reference: 'numeros2', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 400, hanging: 300 } }, run: { color: VERDE, bold: true } } }] },
    { reference: 'numeros', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 400, hanging: 300 } }, run: { color: VERDE, bold: true } } }] },
  ] },
  sections: [
    { // portada
      properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 0, bottom: 0, left: Math.round(2.2 * CM), right: Math.round(2.2 * CM) } } },
      children: portada,
    },
    { // cuerpo
      properties: { page: { size: { width: 11906, height: 16838 },
        margin: { top: Math.round(2.2 * CM), bottom: Math.round(2.2 * CM), left: Math.round(2.2 * CM), right: Math.round(2.2 * CM), header: 600, footer: 600 } } },
      headers: { default: new Header({ children: [new Paragraph({
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: 'D1D5DB', space: 4 } }, spacing: { after: 0 },
        children: [run('Interventores Asturias · Dossier comercial', { size: 18, color: MEDIO })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [
        run('Interventores Asturias · Dossier comercial · página ', { size: 18, color: MEDIO }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONT, size: 18, color: MEDIO })] })] }) },
      children: [
        ...indice,
        ...resumen, ...s1, ...s2,
        ...s3,
        pb(), ...s4, ...s5,
        ...s6, ...s7,
        pb(), ...s8,
        ...s9, ...s10, ...s11,
        ...s12, ...s13, ...s14,
      ],
    },
  ],
});

Packer.toBuffer(doc).then(buf => { fs.writeFileSync(OUT, buf); console.log('Escrito', OUT); });
