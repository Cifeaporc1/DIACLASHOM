// Generador mínimo de documentos Word (.docx) sin librerías: párrafos, tablas con sombreado y saltos de página.
// Un .docx es un .zip con XML dentro; aquí se empaqueta sin comprimir (formato «store»), que Word abre sin problema.

const enc = new TextEncoder();

// ---------- ZIP (sin compresión) ----------
const TABLA_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = TABLA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function zip(archivos) {
  const partes = [];
  const central = [];
  let pos = 0;
  for (const [nombre, contenido] of archivos) {
    const n = enc.encode(nombre);
    const d = typeof contenido === 'string' ? enc.encode(contenido) : contenido;
    const crc = crc32(d);
    const cab = new DataView(new ArrayBuffer(30));
    cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true);
    cab.setUint32(14, crc, true); cab.setUint32(18, d.length, true); cab.setUint32(22, d.length, true);
    cab.setUint16(26, n.length, true);
    partes.push(new Uint8Array(cab.buffer), n, d);
    const cen = new DataView(new ArrayBuffer(46));
    cen.setUint32(0, 0x02014b50, true); cen.setUint16(4, 20, true); cen.setUint16(6, 20, true); cen.setUint16(8, 0x0800, true);
    cen.setUint32(16, crc, true); cen.setUint32(20, d.length, true); cen.setUint32(24, d.length, true);
    cen.setUint16(28, n.length, true); cen.setUint32(42, pos, true);
    central.push(new Uint8Array(cen.buffer), n);
    pos += 30 + n.length + d.length;
  }
  const tamCentral = central.reduce((a, b) => a + b.length, 0);
  const fin = new DataView(new ArrayBuffer(22));
  fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
  fin.setUint32(12, tamCentral, true); fin.setUint32(16, pos, true);
  return new Blob([...partes, ...central, new Uint8Array(fin.buffer)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

// ---------- WordprocessingML ----------
const x = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Trozo de texto: run('texto', { b, i, color: 'RRGGBB', tam: 11, sombra: 'RRGGBB' })
export function run(texto, o = {}) {
  const pr = [
    o.b ? '<w:b/>' : '', o.i ? '<w:i/>' : '', o.u ? '<w:u w:val="single"/>' : '',
    o.color ? `<w:color w:val="${o.color}"/>` : '',
    o.tam ? `<w:sz w:val="${Math.round(o.tam * 2)}"/><w:szCs w:val="${Math.round(o.tam * 2)}"/>` : '',
    o.sombra ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.sombra}"/>` : '',
  ].join('');
  return String(texto ?? '').split('\n').map((l, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(l)}</w:t></w:r>`).join('');
}

// Párrafo: p([runs] | 'texto', { centro, derecha, antes, despues, sangria, saltoAntes, mantener, borde, sombra, interlineado })
export function p(contenido, o = {}) {
  const runs = Array.isArray(contenido) ? contenido.join('') : typeof contenido === 'string' && !contenido.startsWith('<w:r') ? run(contenido, o.run) : (contenido || '');
  const pr = [
    o.saltoAntes ? '<w:pageBreakBefore/>' : '',
    o.mantener ? '<w:keepNext/>' : '',
    o.borde ? `<w:pBdr><w:top w:val="single" w:sz="6" w:space="4" w:color="${o.borde}"/><w:left w:val="single" w:sz="6" w:space="4" w:color="${o.borde}"/><w:bottom w:val="single" w:sz="6" w:space="4" w:color="${o.borde}"/><w:right w:val="single" w:sz="6" w:space="4" w:color="${o.borde}"/></w:pBdr>` : '',
    o.lineaAbajo ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="A6A6A6"/></w:pBdr>' : '',
    o.sombra ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.sombra}"/>` : '',
    `<w:spacing w:before="${Math.round((o.antes ?? 0) * 20)}" w:after="${Math.round((o.despues ?? 6) * 20)}"${o.interlineado ? ` w:line="${Math.round(o.interlineado * 240)}" w:lineRule="auto"` : ''}/>`,
    o.sangria ? `<w:ind w:left="${Math.round(o.sangria * 567)}" w:hanging="${Math.round((o.colgante ?? 0) * 567)}"/>` : '',
    o.centro ? '<w:jc w:val="center"/>' : o.derecha ? '<w:jc w:val="right"/>' : o.justificado ? '<w:jc w:val="both"/>' : '',
  ].join('');
  return `<w:p><w:pPr>${pr}</w:pPr>${runs}</w:p>`;
}

const LINEAS = { gruesa: 'w:val="single" w:sz="18"', fina: 'w:val="single" w:sz="4"', discontinua: 'w:val="dashed" w:sz="4"', no: 'w:val="nil"' };
// Celda: { c: contenido (párrafos), ancho (cm), sombra, span, bordes: { top, bottom, left, right: 'gruesa' | 'fina' | 'discontinua' | 'no' } }
function celda(c) {
  const pr = [
    c.ancho ? `<w:tcW w:w="${Math.round(c.ancho * 567)}" w:type="dxa"/>` : '',
    c.span > 1 ? `<w:gridSpan w:val="${c.span}"/>` : '',
    c.sombra ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.sombra}"/>` : '',
    c.sinBordes ? '<w:tcBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/></w:tcBorders>' : '',
    c.bordes ? `<w:tcBorders>${['top', 'left', 'bottom', 'right'].filter((k) => c.bordes[k]).map((k) => `<w:${k} ${LINEAS[c.bordes[k]]} w:space="0" w:color="000000"/>`).join('')}</w:tcBorders>` : '',
    '<w:vAlign w:val="center"/>',
  ].join('');
  const cont = Array.isArray(c.c) ? c.c.join('') : (c.c || p(''));
  return `<w:tc><w:tcPr>${pr}</w:tcPr>${cont.includes('<w:p>') ? cont : p(cont, { despues: 0 })}</w:tc>`;
}

// Tabla: tabla(filas, { anchos: [cm…], alto (cm por fila), bordes: 'RRGGBB' })
export function tabla(filas, o = {}) {
  const grid = (o.anchos || []).map((a) => `<w:gridCol w:w="${Math.round(a * 567)}"/>`).join('');
  const b = o.bordes || '808080';
  const bordes = o.sinBordes ? '<w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders>'
    : `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="${b}"/>`).join('')}</w:tblBorders>`;
  const filasXML = filas.map((f) => `<w:tr><w:trPr><w:cantSplit/>${o.alto ? `<w:trHeight w:val="${Math.round(o.alto * 567)}" w:hRule="atLeast"/>` : ''}</w:trPr>${f.map(celda).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>${o.centro ? '<w:jc w:val="center"/>' : ''}${bordes}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${filasXML}</w:tbl>`;
}

export function documento(cuerpo, { titulo = 'Documento', pie = '', fuente = 'Calibri' } = {}) {
  const docXML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${cuerpo}<w:sectPr>${pie ? '<w:footerReference w:type="default" r:id="rPie"/>' : ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const pieXML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${run(pie, { tam: 8, color: '7F7F7F' })}<w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:t xml:space="preserve"> · Página </w:t></w:r><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:t>1</w:t></w:r><w:r><w:rPr><w:sz w:val="16"/><w:color w:val="7F7F7F"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${fuente}" w:hAnsi="${fuente}" w:eastAsia="${fuente}" w:cs="${fuente}"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`;
  return zip([
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${x(titulo)}</dc:title><dc:creator>DIACLASHOM</dc:creator></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rEst" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rPie" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>`],
    ['word/document.xml', docXML],
    ['word/styles.xml', estilos],
    ['word/footer1.xml', pieXML],
  ]);
}
