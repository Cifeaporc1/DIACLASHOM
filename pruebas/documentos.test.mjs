// Pruebas de las búsquedas de documentos: node pruebas/documentos.test.mjs
import * as K from '../js/documentos-nucleo.js';
let fallos = 0;
const ok = (n, v, e) => { const b = JSON.stringify(v) === JSON.stringify(e); if (!b) fallos++; console.log(`${b ? 'ok ' : 'FALLO'} ${n}${b ? '' : ` → ${JSON.stringify(v)} (esperado ${JSON.stringify(e)})`}`); };

const docs = [
  { id: 'a', nombre: 'Programación 1274 OCRC.docx', carpeta: 'programacion', texto: 'La recuperación de la evaluación suspensa se hará en junio. Las faltas de asistencia superiores al 15 % suponen la pérdida de la evaluación continua.' },
  { id: 'b', nombre: 'Autorización salida granja.pdf', carpeta: 'cajon', categoria: 'Autorizaciones', descripcion: 'Firmada por las familias', texto: '' },
  { id: 'c', nombre: 'Programación 1279 SG.pdf', carpeta: 'programacion', texto: 'Criterios de evaluación 4.c: registros de CIFEAFARM. Recuperación: examen final.' },
];
ok('términos sin tildes ni mayúsculas', K.terminos('Recuperación  FALTAS'), ['recuperacion', 'faltas']);
ok('frase entre comillas', K.terminos('"faltas de asistencia" junio'), ['faltas de asistencia', 'junio']);
ok('una letra no cuenta, un número sí', K.terminos('a 4 de'), ['4', 'de']);
ok('busca sin tildes y ordena por apariciones', K.buscar(docs, 'recuperacion').map((r) => r.doc.id), ['a', 'c']);
ok('todas las palabras tienen que estar', K.buscar(docs, 'recuperación junio').map((r) => r.doc.id), ['a']);
ok('frase exacta', K.buscar(docs, '"faltas de asistencia"').map((r) => r.doc.id), ['a']);
ok('busca en categoría y descripción aunque no haya texto', K.buscar(docs, 'familias').map((r) => r.doc.id), ['b']);
const f = K.buscar(docs, 'junio')[0].fragmentos[0];
ok('el fragmento conserva tildes y marca la palabra', [f.marca, f.antes.includes('suspensa')], ['junio', true]);
ok('código de CE con punto', K.buscar(docs, '4.c').map((r) => r.doc.id), ['c']);
ok('sin resultados', K.buscar(docs, 'ordeño'), []);
const m = K.marcarTexto('Recuperación y RECUPERACIÓN', 'recuperacion');
ok('marcar texto: dos apariciones con su forma original', m.filter((t) => t.marca).map((t) => t.texto), ['Recuperación', 'RECUPERACIÓN']);
ok('tipo de archivo', ['x.JPG', 'y.pdf', 'z.docx', 'w.xlsx', 'v.zip'].map((n) => K.tipoArchivo(n)), ['Foto', 'PDF', 'Word', 'Excel', 'ZIP']);
ok('tamaño', [500, 2048, 3 * 1024 * 1024].map(K.tamañoTexto), ['500 B', '2 KB', '3,0 MB']);
const mat = K.materialDeDocumento({ id: 'd1', nombre: 'UT1.docx', texto: 'abc', paginas: 2, creado: '2026-12-11T10:00:00Z' });
ok('material de examen desde un documento', mat, { nombre: 'UT1.docx', texto: 'abc', paginas: 2, caracteres: 3, añadido: '2026-12-11', doc: 'd1' });
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodo bien.');
process.exit(fallos ? 1 : 0);
