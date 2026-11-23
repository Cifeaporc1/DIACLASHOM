// Material de clase para los exámenes: saca el texto de archivos Word (.docx) y PDF en el propio aparato.
// El texto se guarda cifrado dentro del examen y va en la petición a Claude. Los archivos no se suben a ningún sitio.

// ---------- .docx: es un .zip; se lee word/document.xml ----------
async function descomprimir(datos) {
  const ds = new DecompressionStream('deflate-raw');
  const flujo = new Blob([datos]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(flujo).arrayBuffer());
}

async function leerZip(buf, buscado) {
  const v = new DataView(buf);
  let fin = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('El archivo no parece un Word (.docx) válido.');
  const total = v.getUint16(fin + 10, true);
  let pos = v.getUint32(fin + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < total; k++) {
    const metodo = v.getUint16(pos + 10, true);
    const tamComp = v.getUint32(pos + 20, true);
    const lnom = v.getUint16(pos + 28, true);
    const lext = v.getUint16(pos + 30, true);
    const lcom = v.getUint16(pos + 32, true);
    const local = v.getUint32(pos + 42, true);
    const nombre = dec.decode(new Uint8Array(buf, pos + 46, lnom));
    if (nombre === buscado) {
      const inicio = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const datos = new Uint8Array(buf, inicio, tamComp);
      return dec.decode(metodo === 0 ? datos : await descomprimir(datos));
    }
    pos += 46 + lnom + lext + lcom;
  }
  throw new Error('No encuentro el texto dentro del Word.');
}

export function textoDeDocumentXML(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const lineas = [];
  for (const p of doc.getElementsByTagNameNS(W, 'p')) {
    let t = '';
    for (const n of p.getElementsByTagNameNS(W, '*')) {
      if (n.localName === 't') t += n.textContent;
      else if (n.localName === 'tab') t += '\t';
      else if (n.localName === 'br') t += '\n';
    }
    lineas.push(t);
  }
  return lineas.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

async function textoDocx(archivo) {
  const xml = await leerZip(await archivo.arrayBuffer(), 'word/document.xml');
  return { texto: textoDeDocumentXML(xml) };
}

// ---------- PDF: con pdf.js, que se carga solo cuando hace falta ----------
let pdfjs = null;
function cargarPdfjs() {
  if (pdfjs) return pdfjs;
  pdfjs = new Promise((ok, mal) => {
    const s = document.createElement('script');
    s.src = 'vendor/pdfjs-3.11.174.min.js';
    s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs-3.11.174.worker.min.js'; ok(window.pdfjsLib); };
    s.onerror = () => { pdfjs = null; mal(new Error('No se ha podido cargar el lector de PDF. Ábrelo con conexión la primera vez.')); };
    document.head.appendChild(s);
  });
  return pdfjs;
}

async function textoPdf(archivo) {
  const lib = await cargarPdfjs();
  const pdf = await lib.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) }).promise;
  const paginas = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    const c = await (await pdf.getPage(i)).getTextContent();
    let t = '';
    for (const it of c.items) t += it.str + (it.hasEOL ? '\n' : '');
    paginas.push(t.replace(/[ \t]+\n/g, '\n').trim());
  }
  return { texto: paginas.join('\n\n').replace(/\n{3,}/g, '\n\n').trim(), paginas: pdf.numPages };
}

export async function extraerTexto(archivo) {
  const nombre = archivo.name;
  const ext = nombre.toLowerCase().split('.').pop();
  let r;
  if (ext === 'docx') r = await textoDocx(archivo);
  else if (ext === 'pdf') r = await textoPdf(archivo);
  else if (ext === 'doc') throw new Error(`«${nombre}» es un Word antiguo (.doc). Ábrelo en Word y guárdalo como .docx.`);
  else throw new Error(`«${nombre}»: solo se pueden añadir Word (.docx) y PDF.`);
  if (r.texto.length < 200) throw new Error(`«${nombre}» casi no tiene texto${ext === 'pdf' ? ' (¿es un PDF escaneado?)' : ''}. Si son imágenes, adjúntalo directamente en el chat.`);
  return { nombre, ...r, caracteres: r.texto.length, añadido: new Date().toISOString().slice(0, 10) };
}
