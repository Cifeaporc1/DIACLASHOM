// Corrección de tablillas de un examen (original y sus modelos B, C…).
// Luis manda las fotos de las portadas al chat del proyecto; Claude devuelve las letras de cada hoja en JSON;
// la app empareja cada hoja con su alumno, corrige con la plantilla del modelo, calcula la nota con la fórmula
// (A − E/3) × 10 / N y la pasa a la calificación PE del examen (que cuenta en el apartado Examen y en sus CE).
// Todo se guarda cifrado como un registro más: { tipo: 'correccion', examen: <id del original>, filas: { clave: {...} } }.
import * as D from './datos.js';
import * as X from './examen-nucleo.js';
import { cargarSheetJS } from './exportar.js';
import { esc, num, modulo, alumnosDe, alumno, ir, diferido, etiqueta, nombre, nombreHTML, hoyISO } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }

const raiz = () => document.getElementById('app');
const $ = (sel) => raiz().querySelector(sel);
const $$ = (sel) => [...raiz().querySelectorAll(sel)];
const fmt = (v) => (v === null || v === undefined ? '—' : num(Math.round(v * 100) / 100));
const evTexto = (ex) => (ex.clase === 'final' || ex.clase === 'extraordinaria' ? X.TIPOS_EXAMEN[ex.clase] : `${ex.ev}.ª ev.${ex.clase === 'recuperacion' ? ' · recuperación' : ''}`);

// Familia: el original y sus modelos, ordenados por letra
export function familia(exOId) {
  const ex = D.obtener(exOId);
  if (!ex) return [];
  const raizId = ex.modeloDe || ex.id;
  return D.porTipo('examen').filter((x) => x.id === raizId || x.modeloDe === raizId)
    .sort((a, b) => (a.modelo || 'A').localeCompare(b.modelo || 'A'));
}
const letraDe = (ex) => ex.modelo || 'A';

export function correccionDe(raizId) {
  return D.porTipo('correccion').find((c) => c.examen === raizId);
}

// Resumen para la pantalla de Notas: cuántas hojas corregidas
export function resumen(raizId) {
  const c = correccionDe(raizId);
  return c ? Object.values(c.filas || {}).filter((f) => f.respuestas).length : 0;
}

export function textoPeticion(fam) {
  const ex = fam[0];
  const m = modulo(ex.modulo);
  const lineas = fam.flatMap((e) => {
    const pt = X.puntuacion(e);
    return [`- Modelo ${letraDe(e)}: ${pt.nTest} preguntas de test${pt.nDes ? ` y ${pt.nDes} de desarrollo (${num(pt.puntosTest)} puntos el test)` : ''}.`, `  Soluciones: ${X.plantillaSoluciones(e)}`];
  });
  const lista = alumnosDe(m.grupo).map((a) => {
    const x = alumno(a.clave) || {};
    const completo = [x.nombre, x.apellido1, x.apellido2].filter(Boolean).join(' ');
    return `- ${a.clave}: ${completo || '(sin nombre cargado en la app)'}`;
  });
  return [
    `DIACLASHOM · Corregir tablillas (examen ${ex.id})`,
    `Módulo: ${etiqueta(m.codigo)} ${m.nombre} · ${ex.titulo || 'Examen'} · ${evTexto(ex)}`,
    'Modelos de este examen y sus soluciones:',
    ...lineas,
    ...(fam.some((e) => (e.preguntas || []).some((q) => q.revision)) ? ['  («*» = pregunta anulada: no cuenta y N baja en 1; «(A/C)» = vale cualquiera de esas letras.)'] : []),
    '',
    'Alumnos del curso (clave: nombre):',
    ...lista,
    '',
    'Te mando las portadas con la tablilla de respuestas (fotos o un PDF con todas). De cada portada:',
    '- comprueba en la carátula que es este examen y lee el modelo («MODELO B»…; si no pone nada, es el A). Si es de otro examen, dilo y no la incluyas;',
    '- lee el nombre tal como está escrito y asígnalo a un alumno de la lista (aunque ponga un solo apellido, el nombre incompleto o poco legible).',
    '  Pon su clave y la seguridad de la asignación: alta, media o baja. No asignes dos hojas al mismo alumno. Si no puedes decidir, deja la clave vacía y explícalo en "nota";',
    '- lee la letra de cada casilla del test, en orden desde la 1: A, B, C o D; «-» si está en blanco;',
    '  «?» si hay tachones, dos letras o no se lee con seguridad (y explícalo en "nota"). No adivines letras;',
    '- corrige con las soluciones de su modelo y nota = (A − E/3) × puntos del test / nº de preguntas (en blanco no cuenta; mínimo 0).',
    'En el chat dame una tabla con nombre escrito, alumno asignado, modelo, aciertos, fallos, en blanco y nota.',
    'Y devuélveme las hojas en un único bloque JSON (como archivo .json si son muchas) para cargarlo en la app, que vuelve a corregir con sus plantillas:',
    `{"diaclashom":"tablillas","examen":"${ex.id}","hojas":[{"nombre":"lo escrito","clave":"ALU…","seguridad":"alta","modelo":"A","respuestas":"ABDC-A?…","nota":"casilla 12: dos letras"}]}`,
  ].join('\n');
}

// Deja como examen teórico la calificación de un examen: prueba escrita, nota única, con sus CE de prueba escrita
// y esa nota en cada CE. Repara las que se cambiaron de instrumento a mano (y por eso perdieron sus CE).
export async function repararCalificaciones() {
  for (const c of D.porTipo('calificacion')) {
    if (!c.examen) continue;
    const ex = D.obtener(c.examen);
    const m = modulo(c.modulo);
    if (!ex || !m) continue;
    const raizEx = ex.modeloDe ? D.obtener(ex.modeloDe) || ex : ex;
    const cesBien = (c.ces || []).length && (c.ces || []).every((x) => m.ce.find((y) => y.codigo === x)?.instrumento === 'PE');
    if (c.instrumento === 'PE' && c.notaUnica && cesBien) continue;
    c.instrumento = 'PE';
    c.notaUnica = true;
    if (!cesBien) c.ces = X.cobertura(m, raizEx).cesNota.map((x) => x.codigo);
    for (const fl of Object.values(c.filas || {})) {
      const v = Number(fl.examen);
      if (fl.examen === undefined || fl.examen === null || fl.examen === '' || Number.isNaN(v)) continue;
      fl.notas = Object.fromEntries(c.ces.map((x) => [x, v]));
    }
    await D.guardar(c);
  }
}

async function asegurarCalificacion(fam) {
  const ids = new Set(fam.map((e) => e.id));
  let c = D.porTipo('calificacion').find((x) => x.examen && ids.has(x.examen));
  if (c) { if (c.instrumento !== 'PE' || !c.notaUnica || !(c.ces || []).length) await repararCalificaciones(); return c; }
  const ex = fam[0];
  const m = modulo(ex.modulo);
  const ces = X.cobertura(m, ex).cesNota.map((x) => x.codigo);
  [c] = await D.guardar({ tipo: 'calificacion', instrumento: 'PE', modulo: m.codigo, ces, titulo: ex.titulo, fecha: ex.fecha || hoyISO(), sesion: '', ut: '', filas: {}, examen: ex.id, notaUnica: true });
  return c;
}

function corregirFila(fam, fila) {
  const ex = fam.find((e) => letraDe(e) === fila.modelo) || fam[0];
  return X.corregirHoja(ex, fila.respuestas || '', fila.desarrollo ?? null);
}

export function vistaCorreccion(exId) {
  const fam = familia(exId);
  if (!fam.length) return marco('Corregir tablillas', '<p class="vacio">Examen no encontrado.</p>', { volver: '#/notas', pestana: 'notas' });
  const ex = fam[0];
  const m = modulo(ex.modulo);
  const alumnos = alumnosDe(m.grupo);
  const reg0 = correccionDe(ex.id);
  const filas = reg0?.filas || {};
  const hayDes = fam.some((e) => X.puntuacion(e).nDes > 0);
  const letras = fam.map(letraDe);

  const fila = (a) => {
    const f = filas[a.clave] || {};
    return `<tr data-clave="${esc(a.clave)}">
      <th scope="row">${nombreHTML(a.clave)}${f.nombreHoja ? `<br><small>Hoja: «${esc(f.nombreHoja)}»</small>` : ''}${f.respuestas ? '<br><button type="button" class="boton mini" data-revisar>Revisar hoja</button>' : ''}</th>
      <td><select data-modelo>${letras.map((l) => `<option ${l === (f.modelo || 'A') ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td data-nota></td><td data-a></td><td data-f></td><td data-b></td><td data-n></td>
      ${hayDes ? `<td><input type="text" inputmode="decimal" class="nota" data-des value="${esc(f.desarrollo ?? '')}" aria-label="Puntos de desarrollo"></td>` : ''}
      <td><input type="text" class="respuestas" data-resp value="${esc(f.respuestas || '')}" autocapitalize="characters" spellcheck="false" aria-label="Respuestas"></td>
    </tr>`;
  };

  marco(`Examen teórico · ${etiqueta(m.codigo)}`, `
    <div class="tarjeta">
      <strong>${esc(ex.titulo || 'Examen')}</strong> · ${evTexto(ex)}<br>
      <span class="sub">Modelos: ${fam.map((e) => `${letraDe(e)} (${X.puntuacion(e).nTest} test${X.puntuacion(e).nDes ? ` + ${X.puntuacion(e).nDes} desarrollo` : ''})`).join(' · ')}. Nota del test = (A − E/3) × puntos del test / N; en blanco no cuenta.</span>
    </div>
    <details class="tarjeta plegable" ${Object.keys(filas).length ? '' : 'open'}>
      <summary>1. Leer las fotos con Claude</summary>
      <ol class="ayuda">
        <li>Copia la petición y pégala en el chat del proyecto DIACLASHOM junto con las portadas (fotos o un PDF con todas). La petición lleva la lista de la clase y las soluciones de cada modelo.</li>
        <li>Claude asigna cada hoja a un alumno, la corrige y te devuelve una tabla y un bloque JSON (o un archivo .json).</li>
        <li>Pégalo aquí o carga el archivo y pulsa «Leer hojas». Revisa los emparejamientos y pulsa «Guardar».</li>
      </ol>
      <p class="mensaje aviso" style="margin:0 0 8px">La petición lleva los nombres de la clase y las portadas llevan el nombre de cada alumno: salen del móvil al mandarlas al chat (lo decidiste así el 10-12-2026). En la app todo queda cifrado.</p>
      ${alumnos.some((a) => { const x = alumno(a.clave) || {}; return !x.nombre && !x.apellido1; }) ? '<p class="mensaje aviso" style="margin:0 0 8px">Hay alumnos sin nombre cargado en la app: Claude no podrá asignarles su hoja por el nombre. Cárgalos en Alumnos → Nombres.</p>' : ''}
      <div class="botones dos">
        <button class="boton secundario" type="button" id="b-pedir">Copiar petición para Claude</button>
        <label class="boton secundario" style="cursor:pointer">Cargar archivo .json<input type="file" id="i-hojas" hidden></label>
      </div>
      <textarea id="t-hojas" rows="4" placeholder="Pega aquí el JSON de las tablillas"></textarea>
      <button class="boton" type="button" id="b-leer">Leer hojas</button>
      <div id="a-hojas" class="ayuda"></div>
    </details>
    <h2>2. Resultados</h2>
    <p class="ayuda">Las filas en amarillo tienen casillas dudosas («?», cuentan como en blanco) o les faltan letras. Pulsa «Revisar hoja» para ver las 90 casillas una a una y corregir las dudosas con la hoja en la mano. También puedes escribir las letras seguidas en la columna Respuestas (A, B, C, D; «-» en blanco).</p>
    <div id="revision"></div>
    <div class="tabla-notas correccion"><table>
      <thead><tr><th>Alumno</th><th>Modelo</th><th>Nota</th><th>Aciertos</th><th>Fallos</th><th>En blanco</th><th>Nº</th>${hayDes ? '<th>Desarrollo<br><small>puntos</small></th>' : ''}<th>Respuestas</th></tr></thead>
      <tbody>${alumnos.map(fila).join('')}</tbody>
    </table></div>
    <p class="estado-guardado" id="guardado"></p>
    <div id="avisos"></div>
    <h2>3. Revisar preguntas</h2>
    <details class="tarjeta plegable" id="d-revisar" ${fam.some((e) => (e.preguntas || []).some((q) => q.revision)) ? 'open' : ''}>
      <summary>Anular una pregunta, cambiar su respuesta o dar dos por buenas</summary>
      <p class="ayuda">Si una pregunta puede dar lugar a error o tiene más de una respuesta buena, cámbiala aquí: se aplica a la misma pregunta en todos los modelos y se recalculan todas las notas. Una pregunta anulada no cuenta para nadie y la nota se calcula sobre las demás. El % de aciertos ayuda a ver qué preguntas han fallado casi todos.</p>
      ${fam.length > 1 ? `<div class="segmento" id="seg-rev">${fam.map((e, k) => `<a href="#" data-rev-modelo="${k}" class="${k === 0 ? 'activo' : ''}">Modelo ${esc(letraDe(e))}</a>`).join('')}</div>` : ''}
      <div id="rev-pregunta"></div>
      <div id="rev-lista"></div>
    </details>
    <div class="botones dos">
      <button class="boton" type="button" id="b-excel">Descargar tabla (Excel)</button>
      <button class="boton secundario" type="button" id="b-calif">Ver las notas del examen teórico</button>
    </div>
    <p class="ayuda">Es el examen teórico (prueba escrita): la nota se pasa sola a su calificación (la misma para el original y sus modelos), que cuenta en el apartado «Examen teórico» de la evaluación y en los CE de prueba escrita. No se mezcla con prácticas ni con el examen práctico final.</p>
  `, { volver: '#/notas', pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  let reg = reg0 || null;
  const obtenerReg = async () => {
    if (!reg) [reg] = await D.guardar({ tipo: 'correccion', examen: ex.id, filas: {} });
    reg.filas = reg.filas || {};
    return reg;
  };

  // Pasa las notas corregidas a la calificación PE (nota única del examen en cada CE)
  const volcar = async () => {
    const c = await asegurarCalificacion(fam);
    c.filas = c.filas || {};
    for (const [clave, f] of Object.entries(reg.filas)) {
      if (!f.respuestas) continue;
      const r = corregirFila(fam, f);
      const fl = (c.filas[clave] = c.filas[clave] || {});
      fl.examen = r.nota;
      fl.notas = Object.fromEntries((c.ces || []).map((x) => [x, r.nota]));
    }
    await D.guardar(c);
  };
  const guardar = diferido(async () => { await D.guardar(reg); await volcar(); aviso.textContent = `Guardado ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}.`; }, 700);

  const pintarFila = (tr) => {
    const clave = tr.dataset.clave;
    const f = reg?.filas?.[clave] || filas[clave] || {};
    const celdas = ['n', 'a', 'f', 'b', 'nota'];
    if (!f.respuestas) { celdas.forEach((k) => { tr.querySelector(`[data-${k}]`).textContent = ''; }); tr.classList.remove('revisar'); return; }
    const r = corregirFila(fam, f);
    tr.querySelector('[data-n]').textContent = r.n;
    tr.querySelector('[data-a]').textContent = r.aciertos;
    tr.querySelector('[data-f]').textContent = r.fallos;
    tr.querySelector('[data-b]').textContent = r.blancos;
    const problemas = [r.dudosas.length ? `${r.dudosas.length} dudosa${r.dudosas.length > 1 ? 's' : ''} (${r.dudosas.join(', ')})` : '', r.faltan ? `faltan ${r.faltan} letras` : '', r.sobran ? `sobran ${r.sobran} letras` : '', r.desarrolloPendiente ? 'falta el desarrollo' : ''].filter(Boolean);
    tr.querySelector('[data-nota]').innerHTML = `<strong>${fmt(r.nota)}</strong>${problemas.length ? `<br><small class="vencido">${esc(problemas.join(' · '))}</small>` : ''}`;
    tr.classList.toggle('revisar', problemas.length > 0);
  };
  $$('tbody tr').forEach(pintarFila);

  const cambiar = async (tr, cambio) => {
    const r = await obtenerReg();
    const clave = tr.dataset.clave;
    r.filas[clave] = { ...(r.filas[clave] || { modelo: 'A' }), ...cambio };
    pintarFila(tr);
    guardar();
  };
  $$('[data-resp]').forEach((inp) => inp.addEventListener('input', () => {
    const tr = inp.closest('tr');
    const limpio = X.limpiarRespuestas(inp.value);
    cambiar(tr, { respuestas: limpio, modelo: tr.querySelector('[data-modelo]').value });
  }));
  $$('[data-modelo]').forEach((s) => s.addEventListener('change', () => cambiar(s.closest('tr'), { modelo: s.value })));

  // ---- Revisar una hoja casilla a casilla ----
  const abrirRevision = (clave) => {
    const caja = $('#revision');
    const tr = raiz().querySelector(`tr[data-clave="${CSS.escape(clave)}"]`);
    const f = reg?.filas?.[clave] || filas[clave] || {};
    const exM = fam.find((e) => letraDe(e) === (f.modelo || 'A')) || fam[0];
    const test = (exM.preguntas || []).filter((p) => p.tipo === 'test');
    const letrasR = X.limpiarRespuestas(f.respuestas || '').padEnd(test.length, '-').split('').slice(0, test.length);
    const r = corregirFila(fam, f);
    const estado = (i) => {
      const c = letrasR[i];
      if (c === '?') return 'dudosa';
      if (c === '-') return 'blanco';
      if (test[i].anulada) return 'anulada';
      return X.esValida(test[i], X.LETRAS.indexOf(c)) ? 'bien' : 'mal';
    };
    const celda = (i) => `<label class="casilla ${estado(i)}" data-i="${i}"><span>${i + 1}</span><select data-casilla="${i}" aria-label="Pregunta ${i + 1}">${['A', 'B', 'C', 'D', '-', '?'].map((l) => `<option ${l === letrasR[i] ? 'selected' : ''} value="${l}">${l === '-' ? '–' : l}</option>`).join('')}</select></label>`;
    caja.innerHTML = `<div class="tarjeta revision-hoja">
      <div class="fila-titulo"><strong>${nombreHTML(clave)}</strong> · modelo ${esc(f.modelo || 'A')}<button type="button" class="boton mini secundario" id="b-cerrar-rev">Cerrar</button></div>
      ${f.notaLectura ? `<p class="mensaje aviso">Claude: ${esc(f.notaLectura)}</p>` : ''}
      <p class="ayuda" id="rev-resumen"></p>
      <label class="campo-check"><input type="checkbox" id="solo-dudosas" ${r.dudosas.length ? 'checked' : ''}> Ver solo las dudosas${r.dudosas.length ? ` (${r.dudosas.length})` : ''}</label>
      <div class="rejilla-casillas">${test.map((_, i) => celda(i)).join('')}</div>
      <p class="ayuda">Verde: acierto · rojo: fallo · gris: en blanco · amarillo: dudosa. Elige la letra que ves en la hoja («–» si está en blanco). Se guarda solo.</p>
    </div>`;
    const resumenRev = () => {
      const x = corregirFila(fam, reg?.filas?.[clave] || f);
      $('#rev-resumen').innerHTML = `Nota <strong>${fmt(x.nota)}</strong> · ${x.aciertos} aciertos · ${x.fallos} fallos · ${x.blancos} en blanco${x.dudosas.length ? ` · <span class="vencido">dudosas: ${x.dudosas.join(', ')}</span>` : ''}`;
    };
    const filtrar = () => { const solo = $('#solo-dudosas').checked; caja.querySelectorAll('.casilla').forEach((l) => { l.hidden = solo && !l.classList.contains('dudosa'); }); };
    resumenRev();
    filtrar();
    $('#solo-dudosas').addEventListener('change', filtrar);
    $('#b-cerrar-rev').addEventListener('click', () => { caja.innerHTML = ''; tr?.scrollIntoView({ block: 'center' }); });
    caja.querySelectorAll('[data-casilla]').forEach((sel) => sel.addEventListener('change', async () => {
      const i = Number(sel.dataset.casilla);
      letrasR[i] = sel.value;
      sel.closest('.casilla').className = `casilla ${estado(i)}`;
      const texto = letrasR.join('');
      tr.querySelector('[data-resp]').value = texto;
      await cambiar(tr, { respuestas: texto, modelo: f.modelo || 'A' });
      resumenRev();
    }));
    caja.scrollIntoView({ block: 'start' });
  };
  $$('[data-revisar]').forEach((b) => b.addEventListener('click', () => abrirRevision(b.closest('tr').dataset.clave)));
  $$('[data-des]').forEach((inp) => inp.addEventListener('input', () => {
    const v = inp.value.trim() === '' ? null : Number(inp.value.replace(',', '.'));
    if (v !== null && Number.isNaN(v)) return;
    cambiar(inp.closest('tr'), { desarrollo: v });
  }));

  // ---- Petición e importación ----
  $('#b-pedir').addEventListener('click', async () => {
    const t = textoPeticion(fam);
    try { await navigator.clipboard.writeText(t); $('#a-hojas').textContent = 'Copiado. Pégalo en el chat del proyecto DIACLASHOM con las fotos.'; } catch {
      $('#a-hojas').innerHTML = `Copia este texto:<textarea class="peticion" readonly rows="8">${esc(t)}</textarea>`;
    }
  });
  $('#i-hojas').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    $('#t-hojas').value = await f.text();
    $('#a-hojas').textContent = `Cargado «${f.name}». Pulsa «Leer hojas».`;
  });
  $('#b-leer').addEventListener('click', () => {
    let d;
    try { d = X.leerTablillas($('#t-hojas').value); } catch (err) { $('#a-hojas').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; return; }
    const ids = fam.map((e) => e.id);
    const otro = d.examen && !ids.includes(d.examen);
    const lista = alumnos.map((a) => { const x = alumno(a.clave) || {}; return { clave: a.clave, palabras: [x.nombre, x.apellido1, x.apellido2].filter(Boolean) }; });
    const opciones = (sel) => `<option value="">— Elige alumno —</option>${alumnos.map((a) => `<option value="${esc(a.clave)}" ${a.clave === sel ? 'selected' : ''}>${esc(nombre(a.clave))}</option>`).join('')}`;
    $('#a-hojas').innerHTML = `
      ${otro ? '<p class="mensaje aviso">Estas hojas se leyeron para otro examen. Comprueba que es el correcto antes de guardar.</p>' : ''}
      <p>${d.hojas.length} hoja${d.hojas.length === 1 ? '' : 's'}. Comprueba a quién corresponde cada una:</p>
      <ul class="lista">${d.hojas.map((h, i) => `<li class="${h.seguridad && h.seguridad !== 'alta' ? 'revisar' : ''}"><span class="crece">«${esc(h.nombre || 'sin nombre')}» · modelo ${esc(h.modelo)} · ${h.respuestas.length} letras${h.seguridad ? ` · asignación ${esc(h.seguridad)}` : ''}${h.nota ? `<span class="sub">${esc(h.nota)}</span>` : ''}</span>
        <select data-hoja="${i}">${opciones(alumnos.some((a) => a.clave === h.clave) ? h.clave : X.emparejarNombre(h.nombre, lista))}</select></li>`).join('')}</ul>
      <button class="boton" type="button" id="b-guardar-hojas">Guardar estas hojas</button>`;
    $('#b-guardar-hojas').addEventListener('click', async () => {
      const elegidos = $$('[data-hoja]').map((s) => s.value);
      const rep = elegidos.filter((v, i) => v && elegidos.indexOf(v) !== i);
      if (rep.length) { alert(`Hay alumnos repetidos: ${[...new Set(rep)].map(nombre).join(', ')}.`); return; }
      const r = await obtenerReg();
      let n = 0;
      d.hojas.forEach((h, i) => {
        const clave = elegidos[i];
        if (!clave) return;
        const modelo = letras.includes(h.modelo) ? h.modelo : 'A';
        r.filas[clave] = { ...(r.filas[clave] || {}), modelo, respuestas: h.respuestas, nombreHoja: h.nombre, notaLectura: h.nota || '', ...(h.desarrollo !== null ? { desarrollo: h.desarrollo } : {}) };
        n++;
      });
      await D.guardar(r);
      await volcar();
      vistaCorreccion(ex.id);
      $('#guardado').textContent = `${n} hoja${n === 1 ? '' : 's'} guardada${n === 1 ? '' : 's'} y notas pasadas a la calificación.`;
    });
  });

  // ---- Excel ----
  $('#b-excel').addEventListener('click', async () => {
    const XLSX = await cargarSheetJS();
    const r0 = reg?.filas || {};
    const resumenFilas = [];
    for (const a of alumnos) {
      const f = r0[a.clave];
      if (!f?.respuestas) continue;
      const r = corregirFila(fam, f);
      const fila = {
        Clave: a.clave, Alumno: nombre(a.clave), Modelo: f.modelo || 'A', 'Nº preguntas': r.n,
        Aciertos: r.aciertos, Fallos: r.fallos, 'En blanco': r.blancos,
        ...(hayDes ? { 'Desarrollo (puntos)': f.desarrollo ?? '' } : {}),
        Nota: r.nota,
        'Preguntas acertadas': r.acertadas.join(', '), 'Preguntas falladas': r.falladas.join(', '), 'Preguntas en blanco': r.blanco.join(', '),
        Dudosas: r.dudosas.join(', '),
      };
      X.limpiarRespuestas(f.respuestas).split('').slice(0, r.n + r.anuladas.length).forEach((c, i) => { fila[`P${i + 1}`] = c === '-' ? '' : c; });
      resumenFilas.push(fila);
    }
    // Por pregunta y modelo: cuántos aciertan, fallan o la dejan en blanco
    const porPregunta = [];
    for (const e of fam) {
      const test = (e.preguntas || []).filter((p) => p.tipo === 'test');
      const hojas = Object.values(r0).filter((f) => f.respuestas && (f.modelo || 'A') === letraDe(e)).map((f) => corregirFila(fam, f));
      test.forEach((p, i) => {
        const n = i + 1;
        porPregunta.push({
          Modelo: letraDe(e), Pregunta: n, Correcta: X.letrasValidas(p), Revisión: X.textoRevision(p) + (p.revision?.motivo ? ` · ${p.revision.motivo}` : ''), CE: p.ce || '',
          Aciertos: hojas.filter((h) => h.acertadas.includes(n)).length,
          Fallos: hojas.filter((h) => h.falladas.includes(n)).length,
          'En blanco': hojas.filter((h) => h.blanco.includes(n)).length,
          Enunciado: p.enunciado,
        });
      });
    }
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, resumenFilas.length ? XLSX.utils.json_to_sheet(resumenFilas) : XLSX.utils.aoa_to_sheet([['Sin hojas corregidas']]), 'Alumnos');
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(porPregunta.length ? porPregunta : [{ Aviso: 'Sin preguntas' }]), 'Por pregunta');
    const nombreArchivo = `${etiqueta(m.codigo)} - ${ex.titulo || 'Examen'} - corrección.xlsx`.replace(/[\\/:*?"<>|]/g, '-');
    XLSX.writeFile(libro, nombreArchivo);
  });

  // ---- 3. Revisar preguntas: anular, cambiar la respuesta o dar varias por buenas, en todos los modelos ----
  let modRev = 0;
  const hojasDe = (e) => Object.entries(reg?.filas || filas).filter(([, f]) => f.respuestas && (f.modelo || 'A') === letraDe(e));
  const pintarListaRev = () => {
    const e = fam[modRev];
    const test = (e.preguntas || []).filter((q) => q.tipo === 'test');
    const hojas = hojasDe(e).map(([, f]) => X.limpiarRespuestas(f.respuestas));
    const n = hojas.length;
    $('#rev-lista').innerHTML = `<div class="tabla-notas"><table class="tabla-rev">
      <thead><tr><th>Nº</th><th>Correcta</th><th>Aciertos</th><th>Fallo más repetido</th></tr></thead>
      <tbody>${test.map((q, i) => {
        const cuenta = [0, 1, 2, 3].map((k) => hojas.filter((h) => h[i] === X.LETRAS[k]).length);
        const bien = cuenta.reduce((t, c, k) => t + (X.esValida(q, k) ? c : 0), 0);
        const pct = n ? Math.round((bien / n) * 100) : null;
        const malas = cuenta.map((c, k) => (X.esValida(q, k) ? -1 : c));
        const masK = malas.indexOf(Math.max(...malas));
        const mas = n && malas[masK] > 0 ? `${X.LETRAS[masK]} (${malas[masK]})` : '';
        return `<tr class="${q.revision ? 'revisada' : pct !== null && pct < 40 ? 'baja' : ''}"><td><button type="button" class="boton mini secundario" data-rev-p="${i}" aria-label="Revisar la pregunta ${i + 1}">${i + 1}</button></td><td>${q.anulada ? '<s>anulada</s>' : esc(X.letrasValidas(q))}</td><td>${pct === null ? '' : `${pct} %`}</td><td>${esc(mas)}</td></tr>`;
      }).join('')}</tbody></table></div>
      <p class="ayuda">${n} hoja${n === 1 ? '' : 's'} del modelo ${esc(letraDe(e))}. Pulsa el número para revisar una pregunta. En rojo, preguntas con menos del 40 % de aciertos; en azul, las ya revisadas.</p>`;
    $$('[data-rev-p]').forEach((b) => b.addEventListener('click', () => abrirPregunta(Number(b.dataset.revP))));
  };
  $$('[data-rev-modelo]').forEach((a) => a.addEventListener('click', (ev) => {
    ev.preventDefault();
    modRev = Number(a.dataset.revModelo);
    $$('[data-rev-modelo]').forEach((x) => x.classList.toggle('activo', x === a));
    $('#rev-pregunta').innerHTML = '';
    pintarListaRev();
  }));

  const abrirPregunta = (iTest) => {
    const e = fam[modRev];
    const test = (e.preguntas || []).filter((q) => q.tipo === 'test');
    const q = test[iTest];
    const hojas = hojasDe(e).map(([, f]) => X.limpiarRespuestas(f.respuestas));
    const otros = fam.filter((x) => x !== e).map((x) => {
      const tx = (x.preguntas || []).filter((y) => y.tipo === 'test');
      const eq = X.preguntaEquivalente(q, { preguntas: tx });
      return { x, tx, eq };
    });
    const opcionesHTML = (pq, validas, attr, cuenta = null) => pq.opciones.map((o, k) => `<label class="campo-check opcion-rev"><input type="checkbox" ${attr}="${k}" ${validas.includes(k) ? 'checked' : ''}> <b>${X.LETRAS[k]}</b> ${esc(o)}${cuenta ? ` <small class="sub">(${cuenta[k]} la marcaron)</small>` : ''}</label>`).join('');
    const cuenta = [0, 1, 2, 3].map((k) => hojas.filter((h) => h[iTest] === X.LETRAS[k]).length);
    const bloqueOtro = ({ x, tx, eq }, k) => {
      const j = eq.indice;
      const qq = tx[j];
      const val = qq ? (q.anulada ? X.respuestasValidas(qq) : X.opcionesEquivalentes(q, X.respuestasValidas(q), qq)) : [];
      return `<div class="otro-modelo" data-otro="${k}">
        <p><strong>Modelo ${esc(letraDe(x))}:</strong> pregunta nº <select data-otro-n="${k}">${tx.map((y, i) => `<option value="${i}" ${i === j ? 'selected' : ''}>${i + 1} · ${esc(String(y.enunciado).slice(0, 60))}</option>`).join('')}</select>
          ${eq.seguridad === 'baja' ? '<br><span class="vencido">No estoy seguro de que sea la misma pregunta: compruébalo.</span>' : eq.seguridad === 'id' ? '<small class="sub"> (la misma pregunta)</small>' : '<small class="sub"> (por el parecido del texto)</small>'}</p>
        <div data-otro-ops="${k}">${qq ? `<p class="sub">${esc(qq.enunciado)}</p>${opcionesHTML(qq, val, `data-otro-v="${k}" data-op`)}` : ''}</div>
      </div>`;
    };
    $('#rev-pregunta').innerHTML = `<div class="tarjeta revision-pregunta">
      <div class="fila-titulo"><strong>Pregunta ${iTest + 1} · modelo ${esc(letraDe(e))}</strong><button type="button" class="boton mini secundario" id="b-cerrar-preg">Cerrar</button></div>
      <p>${esc(q.enunciado)}</p>
      ${q.revision ? `<p class="mensaje aviso">Revisada el ${esc(q.revision.fecha.split('-').reverse().join('/'))}: ${esc(X.textoRevision(q))}${q.revision.motivo ? `. Motivo: ${esc(q.revision.motivo)}` : ''}</p>` : ''}
      <p class="sub">Marca la respuesta o respuestas que valen:</p>
      ${opcionesHTML(q, q.anulada ? [] : X.respuestasValidas(q), 'data-val', cuenta)}
      <label class="campo-check"><input type="checkbox" id="rev-anular" ${q.anulada ? 'checked' : ''}> <strong>Anular la pregunta</strong> (no cuenta para nadie; la nota se calcula sobre las demás)</label>
      <label class="campo"><span>Motivo (sale en el Word corregido y en el Excel)</span><input type="text" id="rev-motivo" value="${esc(q.revision?.motivo || '')}" placeholder="Ej.: la C también es correcta según la UT2, apartado 3"></label>
      ${otros.length ? `<h3>En los otros modelos</h3>${otros.map(bloqueOtro).join('')}` : ''}
      <div class="botones dos">
        <button class="boton" type="button" id="b-aplicar-rev">Aplicar${otros.length ? ' en todos los modelos' : ''} y recalcular notas</button>
        ${q.revision ? '<button class="boton secundario" type="button" id="b-deshacer-rev">Dejarla como estaba</button>' : ''}
      </div>
      <div id="rev-resultado" class="ayuda"></div>
    </div>`;
    $('#rev-pregunta').scrollIntoView({ block: 'start' });
    $('#b-cerrar-preg').addEventListener('click', () => { $('#rev-pregunta').innerHTML = ''; });
    // Al marcar en el modelo actual, se proponen las mismas opciones (por su texto) en los otros modelos
    const proponerOtros = () => {
      const v = $$('[data-val]').filter((c) => c.checked).map((c) => Number(c.dataset.val));
      otros.forEach(({ tx }, k) => {
        const j = Number($(`[data-otro-n="${k}"]`).value);
        const vv = X.opcionesEquivalentes(q, v, tx[j]);
        $$(`[data-otro-v="${k}"]`).forEach((c) => { c.checked = vv.includes(Number(c.dataset.op)); });
      });
    };
    $$('[data-val]').forEach((c) => c.addEventListener('change', proponerOtros));
    otros.forEach(({ tx }, k) => $(`[data-otro-n="${k}"]`).addEventListener('change', (ev) => {
      const qq = tx[Number(ev.target.value)];
      const v = $$('[data-val]').filter((c) => c.checked).map((c) => Number(c.dataset.val));
      $(`[data-otro-ops="${k}"]`).innerHTML = `<p class="sub">${esc(qq.enunciado)}</p>${opcionesHTML(qq, X.opcionesEquivalentes(q, v, qq), `data-otro-v="${k}" data-op`)}`;
    }));

    const aplicar = async (deshacer = false) => {
      const anular = deshacer ? !!q.revision?.antes.anulada : $('#rev-anular').checked;
      const motivo = deshacer ? '' : $('#rev-motivo').value;
      const cambios = [{ x: e, p: q, validas: deshacer ? q.revision.antes.validas : $$('[data-val]').filter((c) => c.checked).map((c) => Number(c.dataset.val)) }];
      otros.forEach(({ x, tx }, k) => {
        const qq = tx[Number($(`[data-otro-n="${k}"]`).value)];
        if (!qq) return;
        cambios.push({ x, p: qq, validas: deshacer ? (qq.revision?.antes.validas || X.respuestasValidas(qq)) : $$(`[data-otro-v="${k}"]`).filter((c) => c.checked).map((c) => Number(c.dataset.op)), anularOtro: deshacer ? !!qq.revision?.antes.anulada : anular });
      });
      if (!anular && cambios.some((c) => !c.validas.length)) { $('#rev-resultado').innerHTML = '<span class="vencido">Marca al menos una respuesta válida en cada modelo, o anula la pregunta.</span>'; return; }
      if (!deshacer && !anular && otros.length && !confirm(`Se aplicará a la pregunta ${iTest + 1} del modelo ${letraDe(e)} y a ${otros.map(({ x }, k) => `la ${Number($(`[data-otro-n="${k}"]`).value) + 1} del modelo ${letraDe(x)}`).join(' y ')}. ¿Seguir?`)) return;
      // Notas antes
      const r0 = await obtenerReg();
      const antes = Object.fromEntries(Object.entries(r0.filas).filter(([, f]) => f.respuestas).map(([k, f]) => [k, corregirFila(fam, f).nota]));
      const uid = q.uid || cambios.map((c) => c.p.uid).find(Boolean) || crypto.randomUUID();
      try {
        for (const c of cambios) { X.revisarPregunta(c.p, { validas: c.validas, anulada: c.anularOtro ?? anular, motivo }); c.p.uid = uid; }
      } catch (err) { $('#rev-resultado').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; return; }
      await D.guardar([...new Set(cambios.map((c) => c.x))]);
      await volcar();
      $$('tbody tr[data-clave]').forEach(pintarFila);
      const cambiadas = Object.entries(r0.filas).filter(([, f]) => f.respuestas).map(([k, f]) => [k, antes[k], corregirFila(fam, f).nota]).filter(([, a, b]) => a !== b);
      pintarListaRev();
      abrirPregunta(iTest);
      $('#rev-resultado').innerHTML = `<strong>Hecho.</strong> ${cambiadas.length ? `Notas que cambian (${cambiadas.length}):<ul>${cambiadas.map(([k, a, b]) => `<li>${nombreHTML(k)}: ${fmt(a)} → <strong>${fmt(b)}</strong></li>`).join('')}</ul>` : 'No cambia ninguna nota.'} Ya están pasadas al examen teórico. Si ya tenías el Word corregido descargado, vuelve a descargarlo.`;
    };
    $('#b-aplicar-rev').addEventListener('click', () => aplicar(false));
    $('#b-deshacer-rev')?.addEventListener('click', () => { if (confirm('¿Dejar la pregunta como estaba antes de revisarla, en todos los modelos?')) aplicar(true); });
  };
  $('#d-revisar').addEventListener('toggle', () => { if ($('#d-revisar').open && !$('#rev-lista').innerHTML) pintarListaRev(); });
  if ($('#d-revisar').open) pintarListaRev();

  $('#b-calif').addEventListener('click', async () => { const c = await asegurarCalificacion(fam); ir(`#/calificacion/${c.id}`); });
  window.addEventListener('hashchange', () => { if (reg) guardar.ya(); }, { once: true });
}
