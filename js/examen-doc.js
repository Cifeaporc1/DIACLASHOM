// Documento del examen, siempre con la misma estructura:
//   1. Portada con los datos del examen.
//   2. Tablilla de respuestas: test (A-B-C-D) y, en otro tono, las de desarrollo para marcar correcta / incorrecta.
//   3. Preguntas: primero el test y después las de desarrollo (con espacio para contestar).
//   4. Solo en el Word corregido: soluciones en la tablilla, ideas clave en su sitio e informe de RA y CE al final.
import { LETRAS, NIVELES, TIPOS_EXAMEN, cobertura, puntuacion } from './examen-nucleo.js';
import { documento, p, run, tabla } from './docx.js';

const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const fechaLarga = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const VERDE = 'C6EFCE';
const TONO_DES = 'E4ECF5';
const GRIS = 'F2F2F2';

// ---------- Datos comunes ----------

export function datosPortada(ex, ctx) {
  const pt = puntuacion(ex);
  const pl = ctx.plantilla || {};
  const filas = [
    ['Módulo', `${ctx.modulo.codigo} ${ctx.modulo.sigla || ''} · ${ctx.modulo.nombre}`],
    ['Curso y grupo', ctx.grupo?.nombre || ''],
    ['Evaluación', ex.clase === 'final' || ex.clase === 'extraordinaria' ? TIPOS_EXAMEN[ex.clase] : `${ex.ev}.ª evaluación${ex.clase === 'recuperacion' ? ' · recuperación' : ''}`],
    ['Fecha', fechaLarga(ex.fecha)],
    ['Duración', ex.duracion || ''],
    ...(pl.profesor ? [['Profesor', pl.profesor]] : []),
  ].filter(([, v]) => v);
  const instr = [];
  if (pt.nTest) instr.push(`${pt.nTest} preguntas tipo test (${num(pt.puntosTest)} puntos). Una sola respuesta correcta: márcala con una X en la tablilla. Cada acierto suma ${num(pt.porTest)}${pt.resta ? `; cada error resta ${num(pt.resta)} (1/${pt.penaliza} de pregunta)` : ''}; en blanco no puntúa.`);
  if (pt.nDes) instr.push(`${pt.nDes} pregunta${pt.nDes > 1 ? 's' : ''} de desarrollo (${num(pt.puntosDes.reduce((a, b) => a + b, 0))} puntos). Contesta en el espacio de cada pregunta; junto a cada una va su puntuación.`);
  for (const l of String(pl.instrucciones || '').split('\n').map((s) => s.trim()).filter(Boolean)) instr.push(l);
  return {
    centro: pl.centro || 'CIFEA de Lorca',
    ciclo: pl.ciclo || 'CFGS Ganadería y Asistencia en Sanidad Animal',
    titulo: ex.titulo || `Examen · ${TIPOS_EXAMEN[ex.clase] || ''}`,
    filas, instr, pt,
  };
}

// Reparto de la tablilla en bloques de columnas, para que quepa en una página.
export function disposicionTablilla(ex) {
  const ps = ex.preguntas || [];
  const nT = ps.filter((q) => q.tipo === 'test').length;
  const nD = ps.length - nT;
  const bloques = Math.max(1, Math.min(3, Math.ceil(Math.max(nT, 1) / 15)));
  const filasT = Math.ceil(nT / bloques);
  const filasD = Math.ceil(nD / bloques);
  const celdaN = (k) => (k < nT ? k + 1 : null);
  const test = Array.from({ length: filasT }, (_, r) => Array.from({ length: bloques }, (_, b) => { const k = b * filasT + r; return k < nT ? celdaN(k) : null; }));
  const des = Array.from({ length: filasD }, (_, r) => Array.from({ length: bloques }, (_, b) => { const k = b * filasD + r; return k < nD ? nT + k + 1 : null; }));
  return { bloques, test, des, nT, nD };
}

function lineasDesarrollo(puntos) { return Math.max(6, Math.min(18, Math.round(Number(puntos || 1) * 5))); }

// ---------- Word ----------

export function word(ex, ctx, { soluciones = true, informe = true } = {}) {
  const d = datosPortada(ex, ctx);
  const ps = ex.preguntas || [];
  const cuerpo = [];

  // 1. Portada
  cuerpo.push(p([run(d.centro, { b: true, tam: 14 })], { centro: true, despues: 2 }));
  cuerpo.push(p([run(d.ciclo, { tam: 11, color: '404040' })], { centro: true, despues: 30 }));
  cuerpo.push(p([run(d.titulo, { b: true, tam: 22 })], { centro: true, despues: 4 }));
  if (soluciones) cuerpo.push(p([run('MODELO CORREGIDO · solo para el profesor', { b: true, tam: 11, color: 'C00000' })], { centro: true, despues: 12 }));
  cuerpo.push(p('', { despues: 12 }));
  cuerpo.push(tabla(d.filas.map(([k, v]) => [{ c: p([run(k, { b: true })], { despues: 0 }), ancho: 4.5, sombra: GRIS }, { c: p(v, { despues: 0 }), ancho: 12.3 }]), { anchos: [4.5, 12.3], alto: 0.8 }));
  cuerpo.push(p('', { despues: 16 }));
  cuerpo.push(tabla([
    [{ c: p([run('Apellidos y nombre', { b: true })], { despues: 0 }), ancho: 4.5, sombra: GRIS }, { c: p(''), ancho: 8.3 }, { c: p([run('Nota', { b: true })], { centro: true, despues: 0 }), ancho: 1.6, sombra: GRIS }, { c: p(''), ancho: 2.4 }],
  ], { anchos: [4.5, 8.3, 1.6, 2.4], alto: 1.4 }));
  cuerpo.push(p('', { despues: 16 }));
  cuerpo.push(p([run('Instrucciones', { b: true, tam: 12 })], { despues: 4 }));
  d.instr.forEach((t) => cuerpo.push(p([run('•  '), run(t)], { sangria: 0.6, colgante: 0.4, despues: 4, justificado: true })));

  // 2. Tablilla
  cuerpo.push(p([run('Tablilla de respuestas', { b: true, tam: 14 })], { saltoAntes: true, despues: 4 }));
  cuerpo.push(p([run(soluciones ? 'Soluciones del test en verde. Las de desarrollo (tono azul) son para marcar al corregir.' : 'Marca con una X la respuesta de cada pregunta tipo test. Las casillas en azul son para el profesor.', { tam: 9, color: '595959' })], { despues: 8 }));
  cuerpo.push(tablillaWord(ex, soluciones));
  cuerpo.push(p('', { despues: 10 }));
  const pt = d.pt;
  const resumen = [
    ...(pt.nTest ? [['Aciertos', 1.8], ['Errores', 1.8], ['En blanco', 1.8], ['Nota test', 1.8]] : []),
    ...(pt.nDes ? [['Desarrollo', 1.8]] : []),
    ['NOTA', 1.8],
  ];
  cuerpo.push(tabla([
    resumen.map(([t, a]) => ({ c: p([run(t, { b: true, tam: 9 })], { centro: true, despues: 0 }), ancho: a, sombra: GRIS })),
    resumen.map(([, a]) => ({ c: p(''), ancho: a })),
  ], { anchos: resumen.map(([, a]) => a), alto: 0.8, centro: true }));

  // 3. Preguntas
  let primera = true;
  ps.forEach((q, i) => {
    const n = i + 1;
    if (q.tipo === 'test' && primera) {
      cuerpo.push(p([run('Preguntas tipo test', { b: true, tam: 14 })], { saltoAntes: true, despues: 2 }));
      cuerpo.push(p([run(`${num(pt.puntosTest)} puntos · acierto +${num(pt.porTest)}${pt.resta ? ` · error −${num(pt.resta)}` : ''} · en blanco 0`, { tam: 9, color: '595959' })], { despues: 8 }));
      primera = false;
    }
    if (q.tipo === 'desarrollo' && (i === 0 || ps[i - 1].tipo !== 'desarrollo')) {
      cuerpo.push(p([run('Preguntas de desarrollo', { b: true, tam: 14 })], { saltoAntes: !!pt.nTest || i > 0, antes: 0, despues: 8 }));
    }
    if (q.tipo === 'test') {
      cuerpo.push(p([run(`${n}. `, { b: true }), run(q.enunciado, { b: true })], { mantener: true, antes: 6, despues: 3, justificado: true }));
      if (soluciones) cuerpo.push(p([run(etiquetaPregunta(q, ctx), { tam: 8, color: '7F7F7F' })], { mantener: true, despues: 2, sangria: 0.6 }));
      q.opciones.forEach((o, k) => {
        const bien = soluciones && k === q.correcta;
        cuerpo.push(p([run(`${LETRAS[k]})  `, { b: true }), run(o, { b: bien }), ...(bien ? [run('   ✔ correcta', { b: true, color: '006100', tam: 9 })] : [])], { sangria: 1.1, colgante: 0.6, despues: 2, mantener: k < 3, sombra: bien ? VERDE : undefined, justificado: true }));
      });
      if (soluciones && q.explicacion) cuerpo.push(p([run(`Por qué: ${q.explicacion}`, { i: true, tam: 9, color: '595959' })], { sangria: 1.1, despues: 4 }));
    } else {
      const iDes = i - pt.nTest;
      cuerpo.push(p([run(`${n}. `, { b: true }), run(q.enunciado, { b: true }), run(`  (${num(pt.puntosDes[iDes])} punto${pt.puntosDes[iDes] === 1 ? '' : 's'})`, { tam: 9, color: '595959' })], { mantener: true, antes: 10, despues: 4, justificado: true }));
      if (soluciones) {
        cuerpo.push(p([run(etiquetaPregunta(q, ctx), { tam: 8, color: '7F7F7F' })], { mantener: true, despues: 2 }));
        cuerpo.push(p([run('Ideas clave que debe contener la respuesta:', { b: true, tam: 10 })], { sombra: TONO_DES, mantener: true, despues: 0, antes: 2 }));
        q.ideasClave.forEach((t, k) => cuerpo.push(p([run('•  '), run(t, { tam: 10 })], { sombra: TONO_DES, sangria: 0.6, colgante: 0.4, despues: 0, mantener: k < q.ideasClave.length - 1 })));
        cuerpo.push(p('', { despues: 6 }));
      } else {
        for (let k = 0; k < lineasDesarrollo(pt.puntosDes[iDes]); k++) cuerpo.push(p(' ', { lineaAbajo: true, despues: 0, antes: 8 }));
      }
    }
  });

  // 4. Informe
  if (informe) cuerpo.push(...informeWord(ex, ctx));

  const pie = `${ctx.modulo.codigo} ${ctx.modulo.sigla || ''} · ${d.titulo}${soluciones ? ' · CORREGIDO' : ''}`;
  return documento(cuerpo.join(''), { titulo: d.titulo, pie });
}

function etiquetaPregunta(q, ctx) {
  const ce = ctx.modulo.ce.find((c) => c.codigo === q.ce);
  return `${ce?.ra || q.ra || ''} · CE ${q.ce || '—'} · nivel ${NIVELES[q.nivel] || '—'}`;
}

function tablillaWord(ex, soluciones) {
  const t = disposicionTablilla(ex);
  const ps = ex.preguntas || [];
  const sep = { c: p(''), ancho: 0.5, sinBordes: true };
  const anchos = [];
  for (let b = 0; b < t.bloques; b++) { if (b) anchos.push(0.5); anchos.push(1.1, 1, 1, 1, 1); }
  const filas = [];
  if (t.nT) {
    const cab = [];
    for (let b = 0; b < t.bloques; b++) {
      if (b) cab.push(sep);
      cab.push({ c: p([run('Nº', { b: true, tam: 9 })], { centro: true, despues: 0 }), ancho: 1.1, sombra: GRIS }, ...LETRAS.map((l) => ({ c: p([run(l, { b: true, tam: 9 })], { centro: true, despues: 0 }), ancho: 1, sombra: GRIS })));
    }
    filas.push(cab);
    for (const fila of t.test) {
      const r = [];
      fila.forEach((n, b) => {
        if (b) r.push(sep);
        if (!n) { r.push({ c: p(''), ancho: 1.1, sinBordes: true }, ...LETRAS.map(() => ({ c: p(''), ancho: 1, sinBordes: true }))); return; }
        const q = ps[n - 1];
        r.push({ c: p([run(String(n), { b: true, tam: 10 })], { centro: true, despues: 0 }), ancho: 1.1, sombra: GRIS });
        LETRAS.forEach((l, k) => {
          const bien = soluciones && q.correcta === k;
          r.push({ c: p(bien ? [run('X', { b: true, color: '006100' })] : '', { centro: true, despues: 0 }), ancho: 1, sombra: bien ? VERDE : undefined });
        });
      });
      filas.push(r);
    }
  }
  if (t.nD) {
    const cab = [];
    for (let b = 0; b < t.bloques; b++) {
      if (b) cab.push(sep);
      cab.push({ c: p([run('Nº', { b: true, tam: 9 })], { centro: true, despues: 0 }), ancho: 1.1, sombra: TONO_DES }, { c: p([run('Correcta', { b: true, tam: 8 })], { centro: true, despues: 0 }), ancho: 2, span: 2, sombra: TONO_DES }, { c: p([run('Incorrecta', { b: true, tam: 8 })], { centro: true, despues: 0 }), ancho: 2, span: 2, sombra: TONO_DES });
    }
    filas.push(cab);
    for (const fila of t.des) {
      const r = [];
      fila.forEach((n, b) => {
        if (b) r.push(sep);
        if (!n) { r.push({ c: p(''), ancho: 1.1, sinBordes: true }, { c: p(''), ancho: 2, span: 2, sinBordes: true }, { c: p(''), ancho: 2, span: 2, sinBordes: true }); return; }
        r.push({ c: p([run(String(n), { b: true, tam: 10 })], { centro: true, despues: 0 }), ancho: 1.1, sombra: TONO_DES }, { c: p(''), ancho: 2, span: 2, sombra: TONO_DES }, { c: p(''), ancho: 2, span: 2, sombra: TONO_DES });
      });
      filas.push(r);
    }
  }
  return tabla(filas, { anchos, alto: 0.62, centro: true });
}

function informeWord(ex, ctx) {
  const c = cobertura(ctx.modulo, ex);
  const out = [];
  out.push(p([run('Informe de RA y CE del examen', { b: true, tam: 14 })], { saltoAntes: true, despues: 2 }));
  out.push(p([run(`CE que la programación evalúa con prueba escrita (PE) en este examen: ${c.objetivo.length}. Cubiertos: ${c.cubiertos.length} (${Math.round(c.pct * 100)} %).`, { tam: 10 })], { despues: 8 }));
  out.push(tabla([
    ['Nº', 'Tipo', 'Nivel', 'RA', 'CE', 'Criterio de evaluación'].map((t, k) => ({ c: p([run(t, { b: true, tam: 9 })], { despues: 0 }), ancho: [1, 1.9, 1.5, 1.2, 1.2, 10][k], sombra: GRIS })),
    ...c.porPregunta.map((q) => [String(q.n), q.tipo === 'test' ? 'Test' : 'Desarrollo', NIVELES[q.nivel] || '—', q.ra, q.ce, q.textoCE].map((t, k) => ({ c: p([run(t, { tam: 9 })], { despues: 0 }), ancho: [1, 1.9, 1.5, 1.2, 1.2, 10][k] }))),
  ], { anchos: [1, 1.9, 1.5, 1.2, 1.2, 10] }));
  out.push(p([run('CE cubiertos', { b: true, tam: 11 })], { antes: 12, despues: 4 }));
  if (!c.cubiertos.length) out.push(p('Ninguno.'));
  c.cubiertos.forEach((x) => out.push(p([run(`${x.codigo} (${x.ra}) `, { b: true, tam: 10 }), run(`${x.texto} `, { tam: 10 }), run(`→ pregunta${x.preguntas.length > 1 ? 's' : ''} ${x.preguntas.join(', ')}`, { tam: 10, color: '006100' })], { despues: 3, sangria: 0.4 })));
  out.push(p([run('CE sin cubrir', { b: true, tam: 11 })], { antes: 10, despues: 4 }));
  if (!c.noCubiertos.length) out.push(p([run('Ninguno: el examen cubre todos los CE de prueba escrita.', { tam: 10, color: '006100' })]));
  c.noCubiertos.forEach((x) => out.push(p([run(`${x.codigo} (${x.ra}) `, { b: true, tam: 10, color: 'C00000' }), run(x.texto, { tam: 10 })], { despues: 3, sangria: 0.4 })));
  if (c.fuera.length) {
    out.push(p([run('Preguntas fuera de lo previsto', { b: true, tam: 11 })], { antes: 10, despues: 4 }));
    c.fuera.forEach((x) => out.push(p([run(`Pregunta ${x.n}: CE ${x.ce || '—'} (${x.motivo}).`, { tam: 10 })], { despues: 3, sangria: 0.4 })));
  }
  const niveles = [1, 2, 3].map((nv) => `${NIVELES[nv]}: ${(ex.preguntas || []).filter((q) => q.nivel === nv).length}`).join(' · ');
  out.push(p([run(`Nivel de las preguntas · ${niveles}`, { tam: 10, color: '595959' })], { antes: 10 }));
  return out;
}

// ---------- HTML para imprimir o guardar como PDF (sin soluciones ni informe) ----------

const h = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function htmlImprimir(ex, ctx) {
  const d = datosPortada(ex, ctx);
  const t = disposicionTablilla(ex);
  const ps = ex.preguntas || [];
  const pt = d.pt;
  const bloque = (fila, des) => fila.map((n, b) => {
    const sep = b ? '<td class="sep"></td>' : '';
    if (!n) return `${sep}<td class="vacia"></td>${des ? '<td class="vacia" colspan="2"></td><td class="vacia" colspan="2"></td>' : '<td class="vacia"></td>'.repeat(4)}`;
    return des ? `${sep}<td class="n des">${n}</td><td class="des" colspan="2"></td><td class="des" colspan="2"></td>` : `${sep}<td class="n">${n}</td>${'<td></td>'.repeat(4)}`;
  }).join('');
  const cabT = Array.from({ length: t.bloques }, (_, b) => `${b ? '<th class="sep"></th>' : ''}<th>Nº</th>${LETRAS.map((l) => `<th>${l}</th>`).join('')}`).join('');
  const cabD = Array.from({ length: t.bloques }, (_, b) => `${b ? '<th class="sep"></th>' : ''}<th class="des">Nº</th><th class="des" colspan="2">Correcta</th><th class="des" colspan="2">Incorrecta</th>`).join('');
  const resumen = [...(pt.nTest ? ['Aciertos', 'Errores', 'En blanco', 'Nota test'] : []), ...(pt.nDes ? ['Desarrollo'] : []), 'NOTA'];
  let preguntas = '';
  ps.forEach((q, i) => {
    const n = i + 1;
    if (q.tipo === 'test' && i === 0) preguntas += `<h2 class="salto">Preguntas tipo test</h2><p class="nota-pt">${num(pt.puntosTest)} puntos · acierto +${num(pt.porTest)}${pt.resta ? ` · error −${num(pt.resta)}` : ''} · en blanco 0</p>`;
    if (q.tipo === 'desarrollo' && (i === 0 || ps[i - 1].tipo !== 'desarrollo')) preguntas += '<h2 class="salto">Preguntas de desarrollo</h2>';
    if (q.tipo === 'test') {
      preguntas += `<div class="pregunta"><p class="enun"><b>${n}.</b> ${h(q.enunciado)}</p><ol class="ops">${q.opciones.map((o, k) => `<li><b>${LETRAS[k]})</b> ${h(o)}</li>`).join('')}</ol></div>`;
    } else {
      const pu = pt.puntosDes[i - pt.nTest];
      preguntas += `<div class="pregunta des"><p class="enun"><b>${n}.</b> ${h(q.enunciado)} <span class="pts">(${num(pu)} punto${pu === 1 ? '' : 's'})</span></p>${'<div class="renglon"></div>'.repeat(lineasDesarrollo(pu))}</div>`;
    }
  });
  return `<article class="examen-impreso">
    <section class="portada">
      <p class="centro">${h(d.centro)}</p><p class="ciclo">${h(d.ciclo)}</p>
      <h1>${h(d.titulo)}</h1>
      <table class="t-datos">${d.filas.map(([k, v]) => `<tr><th>${h(k)}</th><td>${h(v)}</td></tr>`).join('')}</table>
      <table class="alumno"><tr><th>Apellidos y nombre</th><td></td><th>Nota</th><td class="nota"></td></tr></table>
      <h3>Instrucciones</h3><ul>${d.instr.map((x) => `<li>${h(x)}</li>`).join('')}</ul>
    </section>
    <section class="tablilla salto">
      <h2>Tablilla de respuestas</h2>
      <p class="nota-pt">Marca con una X la respuesta de cada pregunta tipo test. Las casillas en azul son para el profesor.</p>
      <table class="rejilla">
        ${t.nT ? `<tr>${cabT}</tr>${t.test.map((f) => `<tr>${bloque(f, false)}</tr>`).join('')}` : ''}
        ${t.nD ? `<tr>${cabD}</tr>${t.des.map((f) => `<tr>${bloque(f, true)}</tr>`).join('')}` : ''}
      </table>
      <table class="resumen"><tr>${resumen.map((r) => `<th>${r}</th>`).join('')}</tr><tr>${resumen.map(() => '<td></td>').join('')}</tr></table>
    </section>
    ${preguntas}
  </article>`;
}
