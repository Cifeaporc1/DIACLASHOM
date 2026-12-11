// Documentos (Cajón desastre, material de clase, programaciones): funciones sin pantallas, para poder probarlas.

export const CARPETAS = {
  cajon: 'Cajón desastre',
  material: 'Material de clase',
  programacion: 'Programación',
};

// Categorías que se proponen en el Cajón desastre; se puede escribir cualquier otra.
export const CATEGORIAS_CAJON = ['Firmas', 'Listados de alumnos', 'Autorizaciones', 'Entregado a los alumnos', 'Normas y protocolos', 'Otros'];

export const LIMITE_TEXTO = 600000; // caracteres de texto que se guardan para buscar

export function normalizar(t) {
  return String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function tamañoTexto(bytes) {
  if (!bytes && bytes !== 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

export function tipoArchivo(nombre, mime = '') {
  const ext = String(nombre).toLowerCase().split('.').pop();
  if (mime.startsWith('image/') || ['jpg', 'jpeg', 'png', 'heic', 'webp', 'gif'].includes(ext)) return 'Foto';
  if (ext === 'pdf' || mime === 'application/pdf') return 'PDF';
  if (['docx', 'doc', 'odt'].includes(ext)) return 'Word';
  if (['xlsx', 'xls', 'ods', 'csv'].includes(ext)) return 'Excel';
  if (['pptx', 'ppt', 'odp'].includes(ext)) return 'Presentación';
  if (['txt', 'md'].includes(ext)) return 'Texto';
  return ext ? ext.toUpperCase() : 'Archivo';
}

// Palabras de la búsqueda (sin tildes ni mayúsculas). Lo que va entre comillas cuenta como una sola frase.
export function terminos(consulta) {
  const out = [];
  const t = normalizar(consulta);
  const re = /"([^"]+)"|(\S+)/g;
  let m;
  while ((m = re.exec(t))) {
    const x = (m[1] || m[2]).trim();
    if (x.length >= 2 || /\d/.test(x)) out.push(x);
  }
  return out;
}

// Busca en nombre, categoría, descripción y texto. Un documento sale si contiene TODOS los términos.
// Devuelve los documentos ordenados por número de apariciones, con hasta `max` fragmentos de texto alrededor.
export function buscar(docs, consulta, { max = 3, ancho = 90 } = {}) {
  const ts = terminos(consulta);
  if (!ts.length) return [];
  const res = [];
  for (const d of docs) {
    const cab = normalizar([d.nombre, d.categoria, d.descripcion].filter(Boolean).join(' · '));
    const texto = String(d.texto || '');
    const tn = normalizar(texto);
    if (!ts.every((t) => cab.includes(t) || tn.includes(t))) continue;
    let veces = 0;
    const posiciones = [];
    for (const t of ts) {
      let i = tn.indexOf(t);
      while (i >= 0) { veces++; posiciones.push([i, t.length]); i = tn.indexOf(t, i + t.length); }
      if (cab.includes(t)) veces += 5;
    }
    posiciones.sort((a, b) => a[0] - b[0]);
    const fragmentos = [];
    let hasta = -1;
    for (const [i, l] of posiciones) {
      if (fragmentos.length >= max) break;
      if (i < hasta) continue;
      const ini = Math.max(0, i - ancho);
      const fin = Math.min(texto.length, i + l + ancho);
      fragmentos.push({ antes: (ini > 0 ? '…' : '') + texto.slice(ini, i), marca: texto.slice(i, i + l), despues: texto.slice(i + l, fin) + (fin < texto.length ? '…' : '') });
      hasta = fin;
    }
    res.push({ doc: d, veces, fragmentos });
  }
  return res.sort((a, b) => b.veces - a.veces || String(a.doc.nombre).localeCompare(String(b.doc.nombre)));
}

// Trozos del texto para pintarlo con las apariciones marcadas: [{texto, marca:true|false}].
export function marcarTexto(texto, consulta) {
  const ts = terminos(consulta);
  const t = String(texto || '');
  if (!ts.length) return [{ texto: t, marca: false }];
  const tn = normalizar(t);
  const marcas = [];
  for (const x of ts) { let i = tn.indexOf(x); while (i >= 0) { marcas.push([i, i + x.length]); i = tn.indexOf(x, i + x.length); } }
  marcas.sort((a, b) => a[0] - b[0]);
  const out = [];
  let pos = 0;
  for (const [a, b] of marcas) {
    if (a < pos) continue;
    if (a > pos) out.push({ texto: t.slice(pos, a), marca: false });
    out.push({ texto: t.slice(a, b), marca: true });
    pos = b;
  }
  if (pos < t.length) out.push({ texto: t.slice(pos), marca: false });
  return out;
}

// Entrada del material de un examen a partir de un documento (para la petición a Claude).
export function materialDeDocumento(d) {
  return { nombre: d.nombre, texto: d.texto || '', paginas: d.paginas || undefined, caracteres: (d.texto || '').length, añadido: (d.creado || new Date().toISOString()).slice(0, 10), doc: d.id };
}
