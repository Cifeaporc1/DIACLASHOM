// Informe del encargado (13-12-2026): Claude lee el informe que entrega el encargado de cada práctica
// (el informe redactado y su tabla de notas a los compañeros) y devuelve un JSON que la app aplica a esa práctica:
//  - la nota que el encargado pone a cada compañero (valorEnc), que se promedia con la de Luis (valor);
//  - la valoración de Claude de los 5 ítems del encargado (itemsClaude), que se promedia con la de Luis (items);
//  - los CE de ejecución práctica (PP) que se trabajaron, como en las preguntas de los exámenes;
//  - un resumen y las anotaciones.
// Sin pantallas, para poder probarlo.
import { valorPractica, notaEncargado, aNumero, mediaPonderada } from './notas.js';

export function textoPeticion({ p, alumnos, encargado, items, modulos, estadoInforme = '', nombre = (c) => c }) {
  const ces = modulos.flatMap((m) => m.ce.filter((c) => c.instrumento === 'PP').map((c) => `- ${m.codigo} ${c.codigo} (${c.ra}, ${c.ut}, ${c.ev}.ª ev.): ${c.texto}`));
  const evs = [...new Set((p.ces || []).map((x) => modulos.find((m) => m.codigo === x.modulo)?.ce.find((c) => c.codigo === x.codigo)?.ev).filter(Boolean))];
  return [
    `DIACLASHOM · Informe del encargado (práctica ${p.id})`,
    `Grupo ${p.grupo} · módulos ${modulos.map((m) => m.codigo).join(' y ')} · práctica del ${p.fecha.split('-').reverse().join('/')}${evs.length ? ` · ${evs.join(' y ')}.ª evaluación según sus CE actuales` : ''}`,
    `Encargado: ${encargado} (${nombre(encargado)})${estadoInforme ? ` · informe ${estadoInforme}` : ''}`,
    '',
    'Te adjunto el informe del encargado (redacción de la práctica y su tabla de notas a los compañeros). Haz esto:',
    '1. Notas a los compañeros: copia la nota que el encargado pone a cada alumno en su tabla, de 0 a 10, y asígnala a su clave de la lista (aunque ponga solo un nombre o un apellido). Si en la tabla aparece que un alumno faltó, ponlo en "faltas" como "falta" (o "justificada" si lo dice). No inventes notas: si un alumno no aparece o no se lee, déjalo fuera y dilo en "avisos".',
    `2. Valora tú al encargado de 0 a 10 en cada uno de estos 5 ítems, por lo que se ve en el informe, con una frase de por qué en cada uno:\n${items.map((t, i) => `   ${i + 1}. ${t}`).join('\n')}\n   En «${items[0]}» valora la forma (completo, ordenado, con su tabla); el plazo lo sabe Luis.`,
    '3. CE: di qué CE de ejecución práctica (PP) se trabajaron en la práctica según el informe, de esta lista (pueden ser de varios módulos y UT). Elige solo los que se ven de verdad en lo que hicieron.',
    ...ces,
    '4. Resume la práctica en 2-3 líneas y anota en "anotaciones" lo que Luis debería saber (incidencias, animales, material, comportamiento).',
    '',
    'Alumnos del grupo (clave: nombre):',
    ...alumnos.map((a) => `- ${a}: ${nombre(a)}`),
    '',
    'En el chat dame una tabla con las notas a los compañeros y tus 5 notas con su motivo. Y devuélveme este bloque JSON:',
    `{"diaclashom":"informe-encargado","practica":"${p.id}","encargado":"${encargado}","notas":{"ALU…":7.5},"faltas":{"ALU…":"falta"},"items":[8,7,9,6,8],"motivos":["…","…","…","…","…"],"ces":[{"modulo":"${modulos[0]?.codigo || ''}","codigo":"2.d"}],"resumen":"…","anotaciones":"…","avisos":"…"}`,
  ].join('\n');
}

export function leerInforme(texto, { p, alumnos, modulos }) {
  const t = String(texto || '');
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i < 0 || j < i) throw new Error('No encuentro el bloque JSON del informe.');
  let d;
  try { d = JSON.parse(t.slice(i, j + 1)); } catch { throw new Error('El JSON del informe no es válido.'); }
  if (d.diaclashom !== 'informe-encargado') throw new Error('Este JSON no es un informe del encargado de DIACLASHOM.');
  if (d.practica && p && d.practica !== p.id) throw new Error('Este informe es de otra práctica (no coincide el número).');
  const validas = new Set(alumnos);
  const avisos = [];
  const notas = {};
  for (const [k, v] of Object.entries(d.notas || {})) {
    const c = String(k).trim().toUpperCase();
    const n = aNumero(v);
    if (!validas.has(c)) { avisos.push(`${k}: no es un alumno del grupo`); continue; }
    if (n === null || n < 0 || n > 10) { avisos.push(`${k}: nota «${v}» no válida`); continue; }
    notas[c] = n;
  }
  const faltas = {};
  for (const [k, v] of Object.entries(d.faltas || {})) {
    const c = String(k).trim().toUpperCase();
    if (validas.has(c) && ['falta', 'justificada'].includes(v)) faltas[c] = v;
  }
  const items = Array.isArray(d.items) ? d.items.slice(0, 5).map((x) => { const n = aNumero(x); return n !== null && n >= 0 && n <= 10 ? n : null; }) : [];
  if (items.length && (items.length < 5 || items.some((x) => x === null))) avisos.push('Los 5 ítems del encargado no están completos: no se aplican.');
  const ces = [];
  for (const x of d.ces || []) {
    const cod = String(x.codigo ?? x).trim();
    const mods = x.modulo ? modulos.filter((m) => m.codigo === String(x.modulo)) : modulos;
    const hit = mods.map((m) => [m, m.ce.find((c) => c.codigo === cod && c.instrumento === 'PP')]).find(([, c]) => c);
    if (hit) ces.push({ modulo: hit[0].codigo, codigo: cod }); else avisos.push(`CE ${cod}: no es un CE de ejecución práctica de estos módulos`);
  }
  const encargado = String(d.encargado || '').trim().toUpperCase();
  return {
    encargado: validas.has(encargado) ? encargado : '',
    notas, faltas,
    items: items.length === 5 && items.every((x) => x !== null) ? items : null,
    motivos: Array.isArray(d.motivos) ? d.motivos.slice(0, 5).map(String) : [],
    ces: ces.filter((x, k) => ces.findIndex((y) => y.modulo === x.modulo && y.codigo === x.codigo) === k),
    resumen: String(d.resumen || ''), anotaciones: String(d.anotaciones || ''),
    avisos: [...avisos, ...(d.avisos ? [String(d.avisos)] : [])],
  };
}

// Aplica lo leído a la práctica. No toca la nota de Luis (valor ni items) ni borra faltas ya puestas.
export function aplicarInforme(p, r) {
  p.filas = p.filas || {};
  if (r.encargado) {
    for (const [k, f] of Object.entries(p.filas)) if (k !== r.encargado && f.rol === 'encargado') delete f.rol;
    const f = (p.filas[r.encargado] = p.filas[r.encargado] || {});
    f.rol = 'encargado';
    f.items = f.items || [null, null, null, null, null];
    delete f.asiste; delete f.noPreparado; delete f.valor; delete f.valorEnc;
    if (r.items) { f.itemsClaude = r.items; f.motivosClaude = r.motivos; }
    if (r.anotaciones) f.anotaciones = r.anotaciones;
  }
  for (const [k, n] of Object.entries(r.notas)) {
    if (k === r.encargado) continue;
    const f = (p.filas[k] = p.filas[k] || {});
    f.valorEnc = n;
  }
  for (const [k, v] of Object.entries(r.faltas)) {
    const f = (p.filas[k] = p.filas[k] || {});
    if (!f.asiste && f.rol !== 'encargado') f.asiste = v;
  }
  if (r.ces.length) { if (!p.cesAntes) p.cesAntes = p.ces || []; p.ces = r.ces; }
  p.informeClaude = { resumen: r.resumen, anotaciones: r.anotaciones, avisos: r.avisos, fecha: new Date().toISOString().slice(0, 10) };
  return p;
}

// Tabla de la evaluación: una columna por práctica (con su encargado y fecha) y una fila por alumno.
// Cada celda: { enc, luis, media, marca } — enc = nota del encargado (o la de Claude si es su día), luis = la de Luis,
// media = lo que cuenta ese día; marca = 'falta' | 'justificada' | 'noPreparado' | 'encargado' | ''.
export function matriz(practicas, alumnos) {
  const cols = [...practicas].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.creado).localeCompare(String(b.creado)))
    .map((p) => ({ p, encargado: Object.entries(p.filas || {}).find(([, f]) => f.rol === 'encargado')?.[0] || '' }));
  const filas = alumnos.map((clave) => {
    const celdas = cols.map(({ p }) => {
      const f = p.filas?.[clave];
      if (!f) return { enc: null, luis: null, media: null, peso: 0, marca: '' };
      const d = valorPractica(f);
      if (f.rol === 'encargado') return { enc: notaEncargado(f.itemsClaude), luis: notaEncargado(f.items), media: d?.valor ?? null, peso: d?.peso || 0, marca: 'encargado' };
      const marca = f.noPreparado ? 'noPreparado' : f.asiste || '';
      return { enc: marca ? null : aNumero(f.valorEnc), luis: marca ? null : aNumero(f.valor), media: d?.valor ?? null, peso: d?.peso || 0, marca };
    });
    const media = mediaPonderada(celdas.filter((c) => c.media !== null && c.peso).map((c) => [c.media, c.peso]));
    return { clave, celdas, media };
  });
  return { cols, filas };
}
