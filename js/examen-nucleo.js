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

export const TIPOS_EXAMEN = {
  parcial: 'Examen de evaluación',
  recuperacion: 'Recuperación de evaluación',
  final: 'Final ordinaria (suficiencia)',
  extraordinaria: '2.ª final ordinaria',
};
export const NIVELES = { 1: 'Básico', 2: 'Medio', 3: 'Alto' };
export const LETRAS = ['A', 'B', 'C', 'D'];

// CE que el examen debería evaluar según la programación: los de instrumento «PE» (prueba escrita)
// de esa evaluación, o de todas en la final. Si Luis ha elegido otros a mano, mandan esos.
export function cesObjetivo(modulo, examen) {
  if (Array.isArray(examen.cesObjetivo)) return modulo.ce.filter((c) => examen.cesObjetivo.includes(c.codigo));
  const todas = examen.clase === 'final' || examen.clase === 'extraordinaria';
  return modulo.ce.filter((c) => c.instrumento === 'PE' && (todas || Number(c.ev) === Number(examen.ev)));
}

export function cobertura(modulo, examen) {
  const objetivo = cesObjetivo(modulo, examen);
  const preguntas = examen.preguntas || [];
  const porCE = new Map(objetivo.map((c) => [c.codigo, []]));
  const fuera = [];
  const porPregunta = preguntas.map((p, i) => {
    const ce = modulo.ce.find((c) => c.codigo === p.ce);
    const n = i + 1;
    if (porCE.has(p.ce)) porCE.get(p.ce).push(n);
    else fuera.push({ n, ce: p.ce || '', motivo: !ce ? 'CE que no existe en el módulo' : ce.instrumento !== 'PE' ? `en la programación se evalúa con ${ce.instrumento}` : `es de la ${ce.ev}.ª evaluación` });
    return { n, tipo: p.tipo, ra: ce?.ra || p.ra || '', ce: p.ce || '', textoCE: ce?.texto || '', nivel: p.nivel || null };
  });
  const cubiertos = objetivo.filter((c) => porCE.get(c.codigo).length).map((c) => ({ ...c, preguntas: porCE.get(c.codigo) }));
  const noCubiertos = objetivo.filter((c) => !porCE.get(c.codigo).length);
  const ras = [...new Set(objetivo.map((c) => c.ra))].map((ra) => ({
    ra, total: objetivo.filter((c) => c.ra === ra).length, cubiertos: cubiertos.filter((c) => c.ra === ra).length,
  }));
  return { objetivo, porPregunta, cubiertos, noCubiertos, fuera, ras, pct: objetivo.length ? cubiertos.length / objetivo.length : 0 };
}

// Puntuación: el test vale «puntosTest» repartidos a partes iguales; cada error resta 1/penaliza de pregunta.
// Las de desarrollo valen sus propios puntos (por defecto, lo que falta hasta 10 a partes iguales).
export function puntuacion(examen) {
  const ps = examen.preguntas || [];
  const nTest = ps.filter((p) => p.tipo === 'test').length;
  const des = ps.filter((p) => p.tipo === 'desarrollo');
  const puntosTest = nTest ? Number(examen.puntosTest ?? (des.length ? 6 : 10)) : 0;
  const porTest = nTest ? puntosTest / nTest : 0;
  const restoDes = Math.max(0, 10 - puntosTest);
  const porDefecto = des.length ? restoDes / des.length : 0;
  const puntosDes = des.map((p) => (p.puntos === undefined || p.puntos === null || p.puntos === '' ? porDefecto : Number(p.puntos)));
  const penaliza = Number(examen.penaliza ?? 3);
  return {
    nTest, nDes: des.length, puntosTest, porTest, puntosDes,
    resta: penaliza ? porTest / penaliza : 0, penaliza,
    total: puntosTest + puntosDes.reduce((a, b) => a + b, 0),
  };
}

// Nota de un alumno a partir de la tablilla corregida (para comprobar el reparto).
export function notaTablilla(examen, respuestas) {
  const pt = puntuacion(examen);
  let nota = 0;
  let iDes = 0;
  (examen.preguntas || []).forEach((p, i) => {
    const r = respuestas[i];
    if (p.tipo === 'test') {
      if (r === null || r === undefined || r === '') return;
      nota += Number(r) === Number(p.correcta) ? pt.porTest : -pt.resta;
    } else {
      if (r === true) nota += pt.puntosDes[iDes];
      else if (typeof r === 'number') nota += r;
      iDes++;
    }
  });
  return Math.max(0, Math.round(nota * 100) / 100);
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
  if (p.tipo === 'test') { q.opciones = p.opciones.map(limpiaTexto); q.correcta = Number(p.correcta); if (p.explicacion) q.explicacion = limpiaTexto(p.explicacion); }
  else { q.ideasClave = p.ideasClave.map(limpiaTexto).filter(Boolean); if (p.puntos !== undefined && p.puntos !== null && p.puntos !== '') q.puntos = Number(p.puntos); }
  return q;
}

// ---------- Respuestas correctas sin patrón ----------
// Luis no quiere que las correctas sigan ningún orden (A, B, C, D, A, B…). Se reparte la letra correcta
// de cada pregunta al azar, con las cuatro letras más o menos igual de usadas, sin tres seguidas iguales
// y sin tramos en escalera (A-B-C o D-C-B). Las opciones «todas/ninguna de las anteriores» no se mueven.

const FIJA = /anteriores|ninguna de las|todas las (respuestas|opciones)|ambas son/i;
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
export function secuenciaSinPatron(n, fijas = [], azar = Math.random) {
  for (let intento = 0; intento < 5000; intento++) {
    const base = Array.from({ length: n }, (_, i) => i % 4);
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(azar() * (i + 1)); [base[i], base[j]] = [base[j], base[i]]; }
    fijas.forEach((v, i) => { if (v !== undefined && v !== null) base[i] = v; });
    if (!tienePatron(base) || intento === 4999) return base;
  }
  return [];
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

// Lee lo que pega Luis (puede venir con texto alrededor o dentro de un bloque ```json).
export function leerImportacion(texto) {
  const t = String(texto || '').trim();
  const bloque = /```(?:json)?\s*([\s\S]*?)```/.exec(t);
  const crudo = bloque ? bloque[1] : t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1);
  let j;
  try { j = JSON.parse(crudo); } catch { throw new Error('No encuentro un examen válido en lo que has pegado. Copia el bloque entero que te he dado.'); }
  if (j?.diaclashom !== 'examen' || !Array.isArray(j.preguntas)) throw new Error('Esto no es un examen de DIACLASHOM.');
  return j;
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
