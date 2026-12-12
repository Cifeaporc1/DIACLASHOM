// Documento del examen, siempre con la misma estructura:
//   1. Portada con los datos del examen.
//   2. Tablilla de respuestas: test (A-B-C-D) y, en otro tono, las de desarrollo para marcar correcta / incorrecta.
//   3. Preguntas: primero el test y después las de desarrollo (con espacio para contestar).
//   4. Solo en el Word corregido: soluciones en la tablilla, ideas clave en su sitio e informe de RA y CE al final.
import { LETRAS, NIVELES, TIPOS_EXAMEN, cobertura, puntuacion, formulaTest, evaluacionTexto, esValida, respuestasValidas, letrasValidas, textoRevision } from './examen-nucleo.js';
import { documento, p, run, tabla } from './docx.js';

const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');
const fechaLarga = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const VERDE = 'C6EFCE';
const TONO_DES = 'E4ECF5';
const GRIS = 'F2F2F2';

// ---------- Datos comunes ----------

const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
// «12 de DICIEMBRE de 2.026», como en la plantilla de Luis
export function fechaPortada(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} de ${MESES[m - 1]} de ${String(y).replace(/^(\d)(\d{3})$/, '$1.$2')}`;
}

export function tituloPorDefecto(clase, ev) {
  return { parcial: `Examen ${ev}ª evaluación`, recuperacion: `Examen recuperación ${ev}ª evaluación`, final: 'Examen final ordinaria', extraordinaria: 'Examen 2ª final ordinaria' }[clase] || 'Examen';
}

export function datosPortada(ex, ctx) {
  const pt = puntuacion(ex);
  const pl = ctx.plantilla || {};
  const curso = (ctx.grupo?.nombre || '').match(/^(\d)/)?.[1];
  const avisos = [];
  if (pt.nTest) avisos.push('Sólo se corregirán las respuestas de la siguiente tabla.');
  if (pt.nTest) avisos.push(pt.penaliza ? `Cada ${pt.penaliza} mal quita 1 bien. Las no contestadas NO se consideran mal` : 'Las respuestas mal no restan. Las no contestadas NO se consideran mal');
  if (pt.nDes) avisos.push('Las preguntas de desarrollo (casillas sombreadas) se contestan en su hoja.');
  for (const l of String(pl.instrucciones || '').split('\n').map((x) => x.trim()).filter(Boolean)) avisos.push(l);
  return {
    cabecera: [
      (ex.titulo || tituloPorDefecto(ex.clase, ex.ev)).toUpperCase() + (ex.modelo ? ` · MODELO ${ex.modelo}` : ''),
      ...String(pl.ciclo || 'CICLO FORMATIVO DE GRADO SUPERIOR\nTÉCNICO SUPERIOR EN GANADERÍA Y ASISTENCIA EN SANIDAD ANIMAL.').split('\n').map((x) => x.trim()).filter(Boolean),
      curso ? `MÓDULO DE ${curso}º` : 'MÓDULO',
      String(ctx.modulo.nombre || '').toUpperCase(),
    ],
    lugarFecha: `${pl.centro || 'C.I.F.E.A. Lorca'} ${fechaPortada(ex.fecha)}`.trim(),
    titulo: ex.titulo || tituloPorDefecto(ex.clase, ex.ev),
    avisos, pt, formula: formulaTest(ex),
  };
}

// Tablilla: filas de 10 números con una casilla debajo para la letra. Primero el test y, a continuación,
// las de desarrollo (sombreadas) para que el profesor marque si están bien o mal.
export function disposicionTablilla(ex) {
  const ps = ex.preguntas || [];
  const nT = ps.filter((q) => q.tipo === 'test').length;
  const total = ps.length;
  const filas = [];
  for (let i = 0; i < Math.ceil(total / 10); i++) filas.push(Array.from({ length: 10 }, (_, k) => (i * 10 + k < total ? i * 10 + k + 1 : null)));
  return { filas, nT, nD: total - nT };
}

function lineasDesarrollo(puntos) { return Math.max(6, Math.min(18, Math.round(Number(puntos || 1) * 5))); }

// ---------- Word ----------

export function word(ex, ctx, { soluciones = true, informe = true } = {}) {
  const d = datosPortada(ex, ctx);
  const ps = ex.preguntas || [];
  const cuerpo = [];

  // 1. Portada y tablilla (una sola página, como la plantilla)
  d.cabecera.forEach((t, k) => cuerpo.push(p([run(t, { b: true })], { centro: true, despues: 4, antes: k ? 0 : 0 })));
  if (soluciones) cuerpo.push(p([run('MODELO CORREGIDO · solo para el profesor', { b: true, color: 'C00000' })], { centro: true, despues: 0, antes: 6 }));
  cuerpo.push(p([run(d.lugarFecha, { b: true })], { centro: true, antes: 18, despues: 18 }));
  cuerpo.push(p([run('Nombre y apellidos: ', { b: true }), run('_'.repeat(42), { b: true })], { centro: true, despues: 18 }));
  d.avisos.forEach((t) => cuerpo.push(p([run(t, { b: true, u: true })], { centro: true, despues: 14 })));
  if (d.formula) cuerpo.push(p([run(d.formula, { tam: 8, color: '404040' })], { centro: true, despues: 6 }));
  cuerpo.push(p('', { despues: 6 }));
  cuerpo.push(tablillaWord(ex, soluciones));
  const pt = d.pt;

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
      if (soluciones && q.revision) cuerpo.push(p([run(`Revisada después del examen: ${textoRevision(q)}${q.revision.motivo ? `. Motivo: ${q.revision.motivo}` : ''}`, { b: true, tam: 9, color: 'C00000' })], { mantener: true, despues: 2, sangria: 0.6 }));
      q.opciones.forEach((o, k) => {
        const bien = soluciones && !q.anulada && esValida(q, k);
        cuerpo.push(p([run(`${LETRAS[k]})  `, { b: true }), run(o, { b: bien }), ...(bien ? [run(respuestasValidas(q).length > 1 ? '   ✔ válida' : '   ✔ correcta', { b: true, color: '006100', tam: 9 })] : [])], { sangria: 1.1, colgante: 0.6, despues: 2, mantener: k < 3, sombra: bien ? VERDE : undefined, justificado: true }));
      });
      if (soluciones && q.explicacion) cuerpo.push(p([run(`Por qué: ${q.explicacion}`, { i: true, tam: 9, color: '595959' })], { sangria: 1.1, despues: q.fuente ? 0 : 4 }));
      if (soluciones && q.fuente) cuerpo.push(p(lineaFuente(q, ctx), { sangria: 1.1, despues: 4 }));
    } else {
      const iDes = i - pt.nTest;
      cuerpo.push(p([run(`${n}. `, { b: true }), run(q.enunciado, { b: true }), run(`  (${num(pt.puntosDes[iDes])} punto${pt.puntosDes[iDes] === 1 ? '' : 's'})`, { tam: 9, color: '595959' })], { mantener: true, antes: 10, despues: 4, justificado: true }));
      if (soluciones) {
        cuerpo.push(p([run(etiquetaPregunta(q, ctx), { tam: 8, color: '7F7F7F' })], { mantener: true, despues: 2 }));
        cuerpo.push(p([run('Ideas clave que debe contener la respuesta:', { b: true, tam: 10 })], { sombra: TONO_DES, mantener: true, despues: 0, antes: 2 }));
        q.ideasClave.forEach((t, k) => cuerpo.push(p([run('•  '), run(t, { tam: 10 })], { sombra: TONO_DES, sangria: 0.6, colgante: 0.4, despues: 0, mantener: k < q.ideasClave.length - 1 })));
        if (q.fuente) cuerpo.push(p(lineaFuente(q, ctx), { antes: 2, despues: 0 }));
        cuerpo.push(p('', { despues: 6 }));
      } else {
        for (let k = 0; k < lineasDesarrollo(pt.puntosDes[iDes]); k++) cuerpo.push(p(' ', { lineaAbajo: true, despues: 0, antes: 8 }));
      }
    }
  });

  // 4. Informe
  if (informe) cuerpo.push(...informeWord(ex, ctx));

  const pie = `${ctx.modulo.codigo} ${ctx.modulo.sigla || ({ 1274: 'OCRC', 1276: 'GRC', 1279: 'SG' })[ctx.modulo.codigo] || ''} · ${d.titulo}${ex.modelo ? ` · Modelo ${ex.modelo}` : ''}${soluciones ? ' · CORREGIDO' : ''}`;
  return documento(cuerpo.join(''), { titulo: d.titulo, pie, fuente: 'Arial' });
}

function etiquetaPregunta(q, ctx) {
  const ce = ctx.modulo.ce.find((c) => c.codigo === q.ce);
  return `${ce?.ra || q.ra || ''} · CE ${q.ce || '—'}${ce ? ` (${evaluacionTexto(ce.ev)}, ${ce.instrumento})` : ''} · nivel ${NIVELES[q.nivel] || '—'}`;
}

// Línea de la fuente en el Word corregido: dónde está la respuesta y de qué CE y evaluación es la pregunta.
function lineaFuente(q, ctx) {
  const ce = ctx.modulo.ce.find((c) => c.codigo === q.ce);
  const deCE = ce ? `  ·  CE ${ce.codigo}, ${evaluacionTexto(ce.ev)}` : '';
  return [run('Fuente: ', { b: true, tam: 9, color: '1F4E79' }), run(q.fuente + deCE, { tam: 9, color: '1F4E79' })];
}

function tablillaWord(ex, soluciones) {
  const t = disposicionTablilla(ex);
  const ps = ex.preguntas || [];
  const A = 1.65;
  const filas = [];
  for (const fila of t.filas) {
    const lado = (k) => ({ left: k === 0 ? 'gruesa' : 'discontinua', right: k === 9 ? 'gruesa' : 'discontinua' });
    filas.push(fila.map((n, k) => {
      const des = n && n > t.nT;
      return { c: p(n ? [run(String(n), { b: true, i: true, u: true })] : '', { centro: true, despues: 0 }), ancho: A, sombra: des ? TONO_DES : undefined, bordes: { top: 'gruesa', bottom: 'discontinua', ...lado(k) } };
    }));
    filas.push(fila.map((n, k) => {
      const des = n && n > t.nT;
      const q = n ? ps[n - 1] : null;
      const letra = soluciones && q?.tipo === 'test' ? (q.anulada ? '✕' : letrasValidas(q)) : '';
      return { c: p(letra ? [run(letra, { b: true, color: '006100', tam: 12 })] : '', { centro: true, despues: 0 }), ancho: A, sombra: letra ? VERDE : des ? TONO_DES : undefined, bordes: { top: 'discontinua', bottom: 'gruesa', ...lado(k) } };
    }));
  }
  return tabla(filas, { anchos: Array(10).fill(A), alto: 0.8, centro: true });
}

function informeWord(ex, ctx) {
  const c = cobertura(ctx.modulo, ex);
  const out = [];
  const evEx = ex.clase === 'final' || ex.clase === 'extraordinaria' ? 'cualquier evaluación' : `la ${ex.ev}.ª evaluación`;
  const AN = [0.9, 1.7, 1.4, 1.1, 1.1, 1.3, 1.4, 7.3];
  out.push(p([run('Informe de RA y CE del examen', { b: true, tam: 14 })], { saltoAntes: true, despues: 2 }));
  const cesNota = c.cesNota.map((x) => x.codigo).join(', ') || 'ninguno';
  out.push(p([run(`CE preguntados: ${c.usados.length}${c.otrasEv.ces.length ? `, ${c.otrasEv.ces.length} de otras evaluaciones (${c.otrasEv.preguntas.length} de ${c.porPregunta.length} preguntas)` : ''}. Todas las preguntas cuentan en la nota del examen, sean del CE y la evaluación que sean. La nota del examen se pone en los CE de prueba escrita de ${evEx}: ${cesNota}.`, { tam: 10 })], { despues: 8 }));
  out.push(tabla([
    ['Nº', 'Tipo', 'Nivel', 'RA', 'CE', 'Evaluación', 'Instrumento', 'Criterio de evaluación'].map((t, k) => ({ c: p([run(t, { b: true, tam: 9 })], { despues: 0 }), ancho: AN[k], sombra: GRIS })),
    ...c.porPregunta.map((q) => [String(q.n), q.tipo === 'test' ? 'Test' : 'Desarrollo', NIVELES[q.nivel] || '—', q.ra, q.ce, q.ev ? `${q.ev}.ª` : '—', q.instrumento, q.textoCE].map((t, k) => ({ c: p([run(t, { tam: 9, b: k === 5 && q.otraEv })], { despues: 0 }), ancho: AN[k] }))),
  ], { anchos: AN }));
  const linea = (x, color) => p([run(`${x.codigo} (${x.ra} · ${evaluacionTexto(x.ev)} · ${x.instrumento}) `, { b: true, tam: 10, color }), run(`${x.texto} `, { tam: 10 }), run(`→ pregunta${x.preguntas.length > 1 ? 's' : ''} ${x.preguntas.join(', ')}`, { tam: 10, color: '006100' })], { despues: 3, sangria: 0.4 });
  const propios = c.usados.filter((x) => !x.otraEv);
  out.push(p([run(ex.clase === 'final' || ex.clase === 'extraordinaria' ? 'CE preguntados' : `CE de ${evEx}`, { b: true, tam: 11 })], { antes: 12, despues: 4 }));
  if (!propios.length) out.push(p([run('Ninguno.', { tam: 10 })]));
  propios.forEach((x) => out.push(linea(x)));
  if (c.otrasEv.ces.length) {
    out.push(p([run('CE de otras evaluaciones (se vuelven a dar; cuentan en la nota del examen)', { b: true, tam: 11 })], { antes: 10, despues: 4 }));
    c.otrasEv.ces.forEach((x) => out.push(linea(x, '1F4E79')));
  }
  if (c.noCubiertos.length) {
    out.push(p([run(c.manual ? 'CE elegidos a mano sin preguntas' : `CE de prueba escrita de ${evEx} sin preguntas`, { b: true, tam: 11 })], { antes: 10, despues: 4 }));
    c.noCubiertos.forEach((x) => out.push(p([run(`${x.codigo} (${x.ra}) `, { b: true, tam: 10, color: 'C00000' }), run(x.texto, { tam: 10 })], { despues: 3, sangria: 0.4 })));
  }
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
  const tablilla = t.filas.map((fila) => `<tr class="nums">${fila.map((n) => `<td class="${n && n > t.nT ? 'des' : ''}">${n || ''}</td>`).join('')}</tr><tr class="resp">${fila.map((n) => `<td class="${n && n > t.nT ? 'des' : ''}"></td>`).join('')}</tr>`).join('');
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
  // Sin márgenes de página (así el navegador no añade fecha, hora, dirección ni número de página):
  // los márgenes y el encabezado propio van en una tabla cuyo thead/tfoot se repite en cada hoja.
  const encabezado = `${ctx.modulo.codigo} ${ctx.modulo.sigla || ({ 1274: 'OCRC', 1276: 'GRC', 1279: 'SG' })[ctx.modulo.codigo] || ''} · ${ctx.modulo.nombre} · ${ex.clase === 'final' || ex.clase === 'extraordinaria' ? TIPOS_EXAMEN[ex.clase] : `${ex.ev}ª evaluación${ex.clase === 'recuperacion' ? ' (recuperación)' : ''}`}${ex.modelo ? ` · Modelo ${ex.modelo}` : ''}`;
  return `<table class="hoja-impresa"><thead><tr><td><div class="cab-pagina">${h(encabezado)}</div></td></tr></thead>
  <tfoot><tr><td><div class="pie-pagina"></div></td></tr></tfoot><tbody><tr><td>
  <article class="examen-impreso">
    <section class="portada">
      ${d.cabecera.map((c) => `<p class="cab">${h(c)}</p>`).join('')}
      <p class="lugar">${h(d.lugarFecha)}</p>
      <p class="nombre">Nombre y apellidos: <span class="raya"></span></p>
      ${d.avisos.map((a) => `<p class="aviso">${h(a)}</p>`).join('')}
      ${d.formula ? `<p class="formula">${h(d.formula)}</p>` : ''}
      <table class="tablilla-l">${tablilla}</table>
    </section>
    ${preguntas}
  </article></td></tr></tbody></table>`;
}
