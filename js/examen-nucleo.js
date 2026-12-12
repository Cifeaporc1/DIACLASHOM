// Núcleo de los exámenes: alcance de CE, cobertura, puntuación e importación de preguntas.
// Sin dependencias, para poder probarlo en Node.
//
// Las preguntas las escribe Claude a partir del material de clase y se importan en la app como JSON:
// {
//   "diaclashom": "examen", "version": 1, "examen": "<id del examen en la app, opcional>",
//   "preguntas": [
//     { "tipo": "test", "enunciado": "…", "opciones": ["…","…","…","…"], "correcta": 0-3, "ra": "RA1", "ce": "1.c", "nivel": 1-3, "explicacion": "…" },
//     { "tipo": "desarrollo", "enunciado": "…", "ideasClave": ["…","…"], "puntos": 1, "ra": "RA2", "ce": "2.d", "nivel": 1-3 },
//     { "n": 5, … }   ← con «n» sustituye a la pregunta número 5 del examen
//   ]
// }
// Cada pregunta puede llevar "fuente": dónde está la respuesta en el material («UT1, apartado 1.2.2 (IDTB)»).
// Solo sale en la app y en el Word corregido, nunca en el PDF de los alumnos.
// Para poner las fuentes a un examen ya hecho: { "diaclashom": "examen", "fuentes": [ { "n": 1, "enunciado": "…", "fuente": "…" } ] }

export const TIPOS_EXAMEN = {
  parcial: 'Examen de evaluación',
  recuperacion: 'Recuperación de evaluación',
  final: 'Final ordinaria (suficiencia)',
  extraordinaria: '2.ª final ordinaria',
};
export const NIVELES = { 1: 'Básico', 2: 'Medio', 3: 'Alto' };
export const LETRAS = ['A', 'B', 'C', 'D'];

// CE donde se pone la nota del examen: los de prueba escrita («PE») de la evaluación del examen, o de todas en la final.
// La nota del examen sale de todas sus preguntas, también las de CE de otras evaluaciones (se vuelven a dar
// porque hacen falta para entender lo de esta). En la calificación PE se pone la misma nota en cada uno de estos CE.
export function cesQueCuentan(modulo, examen) {
  const todas = examen.clase === 'final' || examen.clase === 'extraordinaria';
  return modulo.ce.filter((c) => c.instrumento === 'PE' && (todas || Number(c.ev) === Number(examen.ev)));
}

// ¿Ha elegido Luis los CE a mano? Si no, los elige Claude según el material, sean de la evaluación que sean.
export const cesAMano = (examen) => Array.isArray(examen.cesObjetivo) && examen.cesObjetivo.length > 0;

// CE de referencia para medir la cobertura: los elegidos a mano o, si no, los que cuentan para la nota.
export function cesObjetivo(modulo, examen) {
  if (cesAMano(examen)) return modulo.ce.filter((c) => examen.cesObjetivo.includes(c.codigo));
  return cesQueCuentan(modulo, examen);
}

export const evaluacionTexto = (ev) => (ev ? `${ev}.ª evaluación` : 'evaluación sin datos');
const esFinal = (examen) => examen.clase === 'final' || examen.clase === 'extraordinaria';
// ¿Es el CE de otra evaluación que la del examen? En la final entran todas, así que nunca.
export const deOtraEvaluacion = (ce, examen) => !!ce && !esFinal(examen) && Number(ce.ev) !== Number(examen.ev);

export function cobertura(modulo, examen) {
  const objetivo = cesObjetivo(modulo, examen);
  const manual = cesAMano(examen);
  const preguntas = examen.preguntas || [];
  const porCE = new Map(objetivo.map((c) => [c.codigo, []]));
  const usadosMap = new Map();
  const fuera = [];
  const porPregunta = preguntas.map((p, i) => {
    const ce = modulo.ce.find((c) => c.codigo === p.ce);
    const n = i + 1;
    if (porCE.has(p.ce)) porCE.get(p.ce).push(n);
    if (!ce) fuera.push({ n, ce: p.ce || '', motivo: 'CE que no existe en el módulo' });
    else {
      if (manual && !porCE.has(p.ce)) fuera.push({ n, ce: p.ce, motivo: 'no está entre los CE elegidos a mano' });
      if (!usadosMap.has(ce.codigo)) usadosMap.set(ce.codigo, []);
      usadosMap.get(ce.codigo).push(n);
    }
    return { n, tipo: p.tipo, ra: ce?.ra || p.ra || '', ce: p.ce || '', textoCE: ce?.texto || '', nivel: p.nivel || null, ev: ce?.ev ?? null, instrumento: ce?.instrumento || '', otraEv: deOtraEvaluacion(ce, examen) };
  });
  const cubiertos = objetivo.filter((c) => porCE.get(c.codigo).length).map((c) => ({ ...c, preguntas: porCE.get(c.codigo) }));
  const noCubiertos = objetivo.filter((c) => !porCE.get(c.codigo).length);
  // Todos los CE que pregunta el examen, en el orden de la programación, con su evaluación.
  const usados = modulo.ce.filter((c) => usadosMap.has(c.codigo)).map((c) => ({ ...c, preguntas: usadosMap.get(c.codigo), otraEv: deOtraEvaluacion(c, examen) }));
  // Aviso: preguntas de CE de otras evaluaciones (cuentan en la nota del examen igual que las demás).
  const otrasEv = { ces: usados.filter((c) => c.otraEv), preguntas: porPregunta.filter((q) => q.otraEv) };
  // CE de la calificación PE: reciben la nota del examen.
  const cesNota = cesQueCuentan(modulo, examen);
  const ras = [...new Set(objetivo.map((c) => c.ra))].map((ra) => ({
    ra, total: objetivo.filter((c) => c.ra === ra).length, cubiertos: cubiertos.filter((c) => c.ra === ra).length,
  }));
  return { objetivo, manual, porPregunta, cubiertos, noCubiertos, usados, otrasEv, cesNota, fuera, ras, pct: objetivo.length ? cubiertos.length / objetivo.length : 0 };
}

// Puntuación: el test vale «puntosTest» repartidos a partes iguales; cada error resta 1/penaliza de pregunta.
// Las de desarrollo se reparten «puntosDesarrollo» a partes iguales, salvo que una pregunta tenga sus propios puntos.
// Revisión después del examen: una pregunta de test puede tener varias respuestas válidas o estar anulada.
// Anulada = no cuenta para nadie y la nota del test se calcula sobre las demás (decisión de Luis, 12-12-2026).
export function respuestasValidas(p) {
  const v = Array.isArray(p.validas) && p.validas.length ? p.validas : [p.correcta];
  return [...new Set(v.map(Number))].filter((x) => x >= 0);
}
export function esValida(p, indice) {
  return indice !== null && indice !== undefined && respuestasValidas(p).includes(Number(indice));
}
export function letrasValidas(p) {
  if (p.anulada) return 'anulada';
  return respuestasValidas(p).map((i) => LETRAS[i]).join('/');
}

export function puntuacion(examen) {
  const ps = examen.preguntas || [];
  const nTest = ps.filter((p) => p.tipo === 'test').length;
  const nAnuladas = ps.filter((p) => p.tipo === 'test' && p.anulada).length;
  const nValen = nTest - nAnuladas;
  const des = ps.filter((p) => p.tipo === 'desarrollo');
  // Solo test: siempre sobre 10, con la fórmula (A − E/3) × 10 / N. Con desarrollo, cada parte vale lo que diga Luis.
  const puntosTest = nTest ? (des.length ? Number(examen.puntosTest ?? 6) : 10) : 0;
  const porTest = nValen ? puntosTest / nValen : 0;
  const restoDes = des.length ? Number(examen.puntosDesarrollo ?? Math.max(0, 10 - puntosTest)) : 0;
  const porDefecto = des.length ? restoDes / des.length : 0;
  const puntosDes = des.map((p) => (p.puntos === undefined || p.puntos === null || p.puntos === '' ? porDefecto : Number(p.puntos)));
  const penaliza = Number(examen.penaliza ?? 3);
  return {
    nTest, nAnuladas, nValen, nDes: des.length, puntosTest, porTest, puntosDes,
    resta: penaliza ? porTest / penaliza : 0, penaliza,
    total: puntosTest + puntosDes.reduce((a, b) => a + b, 0),
  };
}

// Fórmula del test para la portada: «Nota test = (A − E/3) × 10 / 80»
export function formulaTest(examen) {
  const pt = puntuacion(examen);
  if (!pt.nTest) return '';
  const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
  const resta = pt.penaliza ? ` − E/${pt.penaliza}` : '';
  return `Nota del test = (A${resta}) × ${num(pt.puntosTest)} / ${pt.nValen}   (A = aciertos${pt.penaliza ? ', E = errores' : ''}; en blanco no cuentan${pt.nAnuladas ? `; ${pt.nAnuladas} anulada${pt.nAnuladas > 1 ? 's' : ''}` : ''})`;
}

// Nota de un alumno a partir de la tablilla corregida (para comprobar el reparto).
export function notaTablilla(examen, respuestas) {
  const pt = puntuacion(examen);
  let aciertos = 0;
  let errores = 0;
  let desarrollo = 0;
  let iDes = 0;
  (examen.preguntas || []).forEach((p, i) => {
    const r = respuestas[i];
    if (p.tipo === 'test') {
      if (p.anulada || r === null || r === undefined || r === '') return;
      if (esValida(p, r)) aciertos++; else errores++;
    } else {
      if (r === true) desarrollo += pt.puntosDes[iDes];
      else if (typeof r === 'number') desarrollo += r;
      iDes++;
    }
  });
  // Test: (A − E/penaliza) × puntos del test / nº de preguntas, como la fórmula de la portada
  const test = pt.nValen ? (aciertos - (pt.penaliza ? errores / pt.penaliza : 0)) * pt.puntosTest / pt.nValen : 0;
  return Math.max(0, Math.round((test + desarrollo + Number.EPSILON) * 100) / 100);
}

function limpiaTexto(v) { return String(v ?? '').trim(); }

export function validarPregunta(p, modulo) {
  const errores = [];
  if (!['test', 'desarrollo'].includes(p.tipo)) errores.push('tipo debe ser «test» o «desarrollo»');
  if (!limpiaTexto(p.enunciado)) errores.push('falta el enunciado');
  if (p.tipo === 'test') {
    if (!Array.isArray(p.opciones) || p.opciones.length !== 4 || p.opciones.some((o) => !limpiaTexto(o))) errores.push('necesita exactamente 4 opciones');
    if (![0, 1, 2, 3].includes(Number(p.correcta))) errores.push('«correcta» debe ser 0, 1, 2 o 3');
  }
  if (p.tipo === 'desarrollo' && (!Array.isArray(p.ideasClave) || !p.ideasClave.filter(limpiaTexto).length)) errores.push('faltan las ideas clave');
  if (modulo && p.ce && !modulo.ce.some((c) => c.codigo === p.ce)) errores.push(`el CE ${p.ce} no existe en ${modulo.codigo}`);
  return errores;
}

export function normalizarPregunta(p, modulo) {
  const ce = modulo?.ce.find((c) => c.codigo === p.ce);
  const q = {
    tipo: p.tipo,
    enunciado: limpiaTexto(p.enunciado),
    ra: ce?.ra || limpiaTexto(p.ra),
    ce: limpiaTexto(p.ce),
    nivel: [1, 2, 3].includes(Number(p.nivel)) ? Number(p.nivel) : 2,
  };
  if (limpiaTexto(p.fuente)) q.fuente = limpiaTexto(p.fuente);
  if (p.tipo === 'test') { q.opciones = p.opciones.map(limpiaTexto); q.correcta = Number(p.correcta); if (p.explicacion) q.explicacion = limpiaTexto(p.explicacion); }
  else { q.ideasClave = p.ideasClave.map(limpiaTexto).filter(Boolean); if (p.puntos !== undefined && p.puntos !== null && p.puntos !== '') q.puntos = Number(p.puntos); }
  return q;
}

// ---------- Respuestas correctas sin patrón ----------
// Luis no quiere que las correctas sigan ningún orden (A, B, C, D, A, B…). Se reparte la letra correcta
// de cada pregunta al azar, con las cuatro letras más o menos igual de usadas, sin tres seguidas iguales
// y sin tramos en escalera (A-B-C o D-C-B). Las opciones «todas/ninguna de las anteriores» no se mueven.

const FIJA = /^\s*(todas|ninguna|ambas)\b.*\b(anteriores|correctas|incorrectas|opciones|respuestas)\b|\b(todas|ninguna) de las (anteriores|opciones|respuestas)\b/i;
export const opcionesFijas = (q) => q.opciones.some((o) => FIJA.test(o));

function tienePatron(sec) {
  for (let i = 2; i < sec.length; i++) {
    const [a, b, c] = [sec[i - 2], sec[i - 1], sec[i]];
    if (a === b && b === c) return true;
    if (b - a === 1 && c - b === 1) return true;
    if (a - b === 1 && b - c === 1) return true;
  }
  return false;
}

// Secuencia de letras correctas (0-3) para n preguntas; «fijas» indica posiciones que no se pueden cambiar.
// Se construye letra a letra (con reinicio si se atasca), así funciona igual con 20 que con 100 preguntas.
export function secuenciaSinPatron(n, fijas = [], azar = Math.random) {
  const fija = (i) => fijas[i] !== undefined && fijas[i] !== null;
  for (let intento = 0; intento < 500; intento++) {
    const quedan = [0, 1, 2, 3].map((l) => Math.ceil((n - l) / 4));
    for (let i = 0; i < n; i++) if (fija(i)) quedan[fijas[i]] = Math.max(0, quedan[fijas[i]] - 1);
    const sec = [];
    let atasco = false;
    for (let i = 0; i < n && !atasco; i++) {
      if (fija(i)) { sec.push(fijas[i]); continue; }
      const validas = [0, 1, 2, 3].filter((l) => quedan[l] > 0 && !tienePatron([...sec.slice(-2), l]));
      if (!validas.length) { atasco = true; break; }
      // Más probable la letra a la que le quedan más usos, para acabar con las cuatro repartidas
      const total = validas.reduce((a, l) => a + quedan[l], 0);
      let r = azar() * total;
      let elegida = validas[validas.length - 1];
      for (const l of validas) { if ((r -= quedan[l]) < 0) { elegida = l; break; } }
      sec.push(elegida);
      quedan[elegida]--;
    }
    if (!atasco && !tienePatron(sec)) return sec;
  }
  // Muy improbable: sin repartir del todo, pero sin patrón
  const sec = [];
  for (let i = 0; i < n; i++) {
    if (fija(i)) { sec.push(fijas[i]); continue; }
    const v = [0, 1, 2, 3].filter((l) => !tienePatron([...sec.slice(-2), l]));
    sec.push(v[Math.floor(azar() * v.length)]);
  }
  return sec;
}

function moverCorrecta(q, destino, azar) {
  const correcta = q.opciones[q.correcta];
  const resto = q.opciones.filter((_, k) => k !== q.correcta);
  for (let i = resto.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [resto[i], resto[j]] = [resto[j], resto[i]]; }
  resto.splice(destino, 0, correcta);
  return { ...q, opciones: resto, correcta: destino };
}

// Recoloca las opciones del test. «solo»: índices de las preguntas que se pueden tocar (por defecto, todas).
export function barajarRespuestas(preguntas, { solo = null, azar = Math.random } = {}) {
  const test = preguntas.map((q, i) => ({ q, i })).filter((x) => x.q.tipo === 'test');
  const libre = (x) => (solo ? solo.includes(x.i) : true) && !opcionesFijas(x.q);
  const fijas = test.map((x) => (libre(x) ? null : x.q.correcta));
  const sec = secuenciaSinPatron(test.length, fijas, azar);
  const out = [...preguntas];
  test.forEach((x, k) => { if (libre(x)) out[x.i] = moverCorrecta(x.q, sec[k], azar); });
  return out;
}

// ---------- Modelos B, C… ----------
// Copia de las preguntas con otro orden (el test entre sí y el desarrollo entre sí) y otras letras correctas.
export function prepararModelo(preguntas, azar = Math.random) {
  const mezcla = (l) => { const a = l.map((q) => JSON.parse(JSON.stringify(q))); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const nuevas = [...mezcla(preguntas.filter((q) => q.tipo === 'test')), ...mezcla(preguntas.filter((q) => q.tipo !== 'test'))];
  return barajarRespuestas(nuevas, { azar });
}
export function siguienteLetra(usadas) {
  for (const l of 'BCDEFGHIJ') if (!usadas.includes(l)) return l;
  return 'Z';
}

// Lee lo que pega Luis (puede venir con texto alrededor o dentro de un bloque ```json).
export function leerImportacion(texto) {
  const t = String(texto || '').trim();
  const bloque = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  const crudo = bloque ? bloque[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  let j;
  try { j = JSON.parse(crudo); } catch { throw new Error('No encuentro un examen válido en lo que has pegado. Copia el bloque entero que te he dado.'); }
  if (j?.diaclashom !== 'examen' || !(Array.isArray(j.preguntas) || Array.isArray(j.fuentes))) throw new Error('Esto no es un examen de DIACLASHOM.');
  return j;
}

// ---------- Fuentes (dónde está cada respuesta en el material) ----------
const plano = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9ñ]+/g, ' ').trim();
function parecido(a, b) {
  const pa = new Set(plano(a).split(' ').filter((w) => w.length > 2));
  const pb = new Set(plano(b).split(' ').filter((w) => w.length > 2));
  if (!pa.size || !pb.size) return 0;
  let comunes = 0;
  for (const w of pa) if (pb.has(w)) comunes++;
  return comunes / Math.min(pa.size, pb.size);
}
// Pone la fuente a cada pregunta. Se busca por número y se comprueba con el enunciado; si Luis ha movido
// preguntas o las ha retocado, se busca por el enunciado (igual o casi igual). Las que no aparecen se avisan.
export function aplicarFuentes(examen, fuentes) {
  const preguntas = (examen.preguntas || []).map((q) => ({ ...q }));
  const usadas = new Set();
  const sinEncontrar = [];
  let puestas = 0;
  for (const f of fuentes) {
    const fuente = limpiaTexto(f.fuente);
    if (!fuente) continue;
    const n = Number(f.n);
    let i = -1;
    if (n >= 1 && n <= preguntas.length && (!f.enunciado || plano(preguntas[n - 1].enunciado) === plano(f.enunciado))) i = n - 1;
    if (i < 0 && f.enunciado) i = preguntas.findIndex((q, k) => !usadas.has(k) && plano(q.enunciado) === plano(f.enunciado));
    if (i < 0 && f.enunciado) {
      let mejor = 0;
      preguntas.forEach((q, k) => { const v = parecido(q.enunciado, f.enunciado); if (!usadas.has(k) && v > mejor) { mejor = v; i = k; } });
      if (mejor < 0.8) i = -1;
    }
    if (i < 0) { sinEncontrar.push(f.n || limpiaTexto(f.enunciado).slice(0, 60)); continue; }
    usadas.add(i);
    preguntas[i].fuente = fuente;
    puestas++;
  }
  return { preguntas, puestas, sinEncontrar };
}

// Aplica la importación: las preguntas con «n» sustituyen a esa; las demás se añaden (o sustituyen todo si «modo» es «todo»).
export function aplicarImportacion(examen, imp, modulo, modo = 'añadir') {
  const errores = [];
  imp.preguntas.forEach((p, i) => { for (const e of validarPregunta(p, modulo)) errores.push(`Pregunta ${p.n || i + 1}: ${e}`); });
  if (errores.length) throw new Error(errores.join('\n'));
  let preguntas = modo === 'todo' ? [] : [...(examen.preguntas || [])];
  let cambiadas = 0;
  let nuevas = 0;
  for (const p of imp.preguntas) {
    const q = normalizarPregunta(p, modulo);
    const n = Number(p.n);
    q.__nueva = true;
    if (n && modo !== 'todo') {
      if (n < 1 || n > preguntas.length) throw new Error(`No hay pregunta número ${n} para sustituir.`);
      preguntas[n - 1] = q; cambiadas++;
    } else { preguntas.push(q); nuevas++; }
  }
  // El test va primero y el desarrollo después, para que la tablilla siga el orden del examen.
  const nuevasQ = new Set();
  preguntas.forEach((q, i) => { if (q.__nueva) nuevasQ.add(q); });
  preguntas = [...preguntas.filter((p) => p.tipo === 'test'), ...preguntas.filter((p) => p.tipo === 'desarrollo')];
  // Solo se recolocan las preguntas que llegan ahora; las que ya estaban (quizá editadas a mano) no se tocan.
  const solo = preguntas.map((q, i) => (nuevasQ.has(q) ? i : -1)).filter((i) => i >= 0);
  preguntas = barajarRespuestas(preguntas, { solo }).map(({ __nueva, ...q }) => q);
  return { preguntas, cambiadas, nuevas };
}

// ---------- Corrección de tablillas (10-12-2026) ----------
// Claude lee las portadas (fotos o un PDF con todas) y devuelve, por hoja, el nombre escrito, el alumno de la lista
// al que corresponde (clave y seguridad), el modelo y la letra de cada casilla:
// { "diaclashom": "tablillas", "examen": "<id>", "hojas": [ { "nombre": "…", "clave": "ALU…", "seguridad": "alta", "modelo": "A", "respuestas": "ABD-C?…" } ] }
// «-» = en blanco; «?» = dudosa (tachón, dos letras, ilegible): hay que revisarla y cuenta como en blanco hasta entonces.
export function leerTablillas(texto) {
  let t = String(texto || '').trim();
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i < 0 || j < i) throw new Error('No encuentro el bloque JSON de las tablillas.');
  let d;
  try { d = JSON.parse(t.slice(i, j + 1)); } catch { throw new Error('El JSON de las tablillas no es válido.'); }
  if (!Array.isArray(d.hojas)) throw new Error('El JSON no trae la lista «hojas».');
  return {
    examen: d.examen || null,
    hojas: d.hojas.map((h) => ({
      nombre: String(h.nombre || '').trim(),
      clave: String(h.clave || '').trim().toUpperCase(),
      seguridad: String(h.seguridad || '').trim().toLowerCase(),
      modelo: String(h.modelo || 'A').trim().toUpperCase() || 'A',
      respuestas: limpiarRespuestas(Array.isArray(h.respuestas) ? h.respuestas.map((x) => x || '-').join('') : h.respuestas),
      desarrollo: h.desarrollo === undefined || h.desarrollo === null || h.desarrollo === '' ? null : Number(h.desarrollo),
      nota: String(h.nota || h.dudas || '').trim(),
    })),
  };
}

// Deja solo A-D, «-» y «?». Acepta minúsculas, espacios y separadores.
export function limpiarRespuestas(s) {
  return String(s || '').toUpperCase().replace(/[\s,;|/]/g, '').replace(/[_·.]/g, '-').replace(/[^ABCD?-]/g, '?');
}

const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zñ\s]/g, ' ').split(/\s+/).filter((x) => x.length > 1);

// Empareja el nombre escrito en la hoja con un alumno de la lista: [{clave, palabras:[…]}].
// Devuelve la clave si hay un candidato claro (comparte al menos 2 palabras, o 1 si el nombre escrito solo tiene una, y nadie empata).
export function emparejarNombre(escrito, alumnos) {
  const p = new Set(sinAcentos(escrito));
  if (!p.size) return null;
  const puntos = alumnos.map((a) => ({ clave: a.clave, n: sinAcentos(a.palabras.join(' ')).filter((x) => p.has(x)).length }))
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  if (!puntos.length) return null;
  const minimo = Math.min(2, p.size);
  if (puntos[0].n < minimo) return null;
  if (puntos[1] && puntos[1].n === puntos[0].n) return null;
  return puntos[0].clave;
}

// Corrige una hoja con un modelo del examen. respuestas: texto con una letra por pregunta de test, en orden.
export function corregirHoja(examen, respuestas, desarrollo = null) {
  const test = (examen.preguntas || []).filter((p) => p.tipo === 'test');
  const r = limpiarRespuestas(respuestas);
  const acertadas = [];
  const falladas = [];
  const blanco = [];
  const dudosas = [];
  const anuladas = [];
  test.forEach((p, i) => {
    const c = r[i];
    const n = i + 1;
    if (p.anulada) { anuladas.push(n); return; }
    if (c === '?') { dudosas.push(n); blanco.push(n); return; }
    if (!c || c === '-') { blanco.push(n); return; }
    if (esValida(p, LETRAS.indexOf(c))) acertadas.push(n); else falladas.push(n);
  });
  // Misma fórmula que la portada: (A − E/3) × puntos del test / N (+ desarrollo), mínimo 0
  const arr = [];
  let k = 0;
  for (const p of examen.preguntas || []) {
    if (p.tipo === 'test') { const c = r[k++]; arr.push(c && LETRAS.includes(c) ? LETRAS.indexOf(c) : null); } else arr.push(0);
  }
  let nota = notaTablilla(examen, arr);
  const pt = puntuacion(examen);
  if (pt.nDes && desarrollo !== null && !Number.isNaN(Number(desarrollo))) nota = Math.round(Math.min(pt.total, nota + Number(desarrollo)) * 100) / 100;
  return {
    n: test.length - anuladas.length, aciertos: acertadas.length, fallos: falladas.length, blancos: blanco.length,
    acertadas, falladas, blanco, dudosas, anuladas, nota,
    sobran: Math.max(0, r.length - test.length), faltan: Math.max(0, test.length - r.length),
    desarrolloPendiente: pt.nDes > 0 && (desarrollo === null || desarrollo === undefined || desarrollo === ''),
  };
}

// Soluciones del test de un modelo, en letras y de 10 en 10: «1-10 ABCDABCDAB · 11-20 …»
export function plantillaSoluciones(examen) {
  // Una letra por pregunta; anulada = «*»; varias válidas = «(A/C)».
  const t = (examen.preguntas || []).filter((p) => p.tipo === 'test').map((p) => (p.anulada ? '*' : respuestasValidas(p).length > 1 ? `(${letrasValidas(p)})` : LETRAS[p.correcta] || '?'));
  const trozos = [];
  for (let i = 0; i < t.length; i += 10) trozos.push(`${i + 1}-${Math.min(i + 10, t.length)} ${t.slice(i, i + 10).join('')}`);
  return trozos.join(' · ');
}

// ---------- Revisión de preguntas después del examen (anular, cambiar o dar varias por buenas) ----------

// Pregunta del otro modelo que corresponde a `p`: por su identificador común si lo tienen, si no por parecido
// del enunciado y de la respuesta correcta (y mismo CE). Devuelve { indice, seguridad: 'id' | 'alta' | 'baja' }.
export function preguntaEquivalente(p, destino) {
  const ps = destino.preguntas || [];
  if (p.uid) { const i = ps.findIndex((q) => q.uid === p.uid); if (i >= 0) return { indice: i, seguridad: 'id' }; }
  const textoOk = (q) => (q.opciones || [])[q.correcta] || '';
  const puntos = ps.map((q, i) => (q.tipo !== p.tipo ? { i, v: -1 } : { i, v: 0.5 * parecido(p.enunciado, q.enunciado) + 0.5 * parecido(textoOk(p), textoOk(q)) + (p.ce && p.ce === q.ce ? 0.15 : 0) })).sort((a, b) => b.v - a.v);
  if (!puntos.length || puntos[0].v <= 0) return { indice: -1, seguridad: 'baja' };
  const [a, b] = puntos;
  return { indice: a.i, seguridad: a.v >= 0.6 && (!b || a.v - b.v >= 0.15) ? 'alta' : 'baja' };
}

// Opciones del otro modelo que equivalen a las opciones `indices` de `p` (por el texto de cada opción).
export function opcionesEquivalentes(p, indices, q) {
  const out = [];
  for (const i of indices) {
    const t = (p.opciones || [])[i];
    let mejor = -1;
    let v = 0;
    (q.opciones || []).forEach((o, k) => { const x = plano(o) === plano(t) ? 2 : parecido(t, o); if (x > v) { v = x; mejor = k; } });
    if (mejor >= 0 && v >= 0.34 && !out.includes(mejor)) out.push(mejor);
  }
  return out;
}

// Aplica la revisión a una pregunta de test. Guarda cómo era al principio para poder volver atrás.
export function revisarPregunta(p, { validas, anulada = false, motivo = '' }, fecha = new Date().toISOString().slice(0, 10)) {
  const v = [...new Set((validas || []).map(Number))].filter((x) => x >= 0 && x < (p.opciones || []).length).sort((a, b) => a - b);
  if (!anulada && !v.length) throw new Error('Marca al menos una respuesta válida, o anula la pregunta.');
  const antes = p.revision?.antes || { correcta: p.correcta, validas: respuestasValidas(p), anulada: !!p.anulada };
  if (v.length) p.correcta = v.includes(Number(p.correcta)) ? Number(p.correcta) : v[0];
  if (v.length > 1) p.validas = v; else delete p.validas;
  if (anulada) p.anulada = true; else delete p.anulada;
  const igual = !anulada && !antes.anulada && JSON.stringify(respuestasValidas(p)) === JSON.stringify([...antes.validas].sort((a, b) => a - b));
  if (igual) { delete p.revision; if (p.correcta !== antes.correcta) p.correcta = antes.correcta; } else p.revision = { antes, fecha, motivo: String(motivo || '').trim() };
  return p;
}

// Texto corto de lo que se ha cambiado en una pregunta: «anulada», «válidas A/C (antes B)»…
export function textoRevision(p) {
  if (!p.revision) return '';
  const antes = (p.revision.antes.validas || [p.revision.antes.correcta]).map((i) => LETRAS[i]).join('/');
  if (p.anulada) return `anulada (era ${antes})`;
  return `${respuestasValidas(p).length > 1 ? 'válidas' : 'correcta'} ${letrasValidas(p)} (antes ${antes})`;
}
