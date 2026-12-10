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

async function asegurarCalificacion(fam) {
  const ids = new Set(fam.map((e) => e.id));
  let c = D.porTipo('calificacion').find((x) => x.examen && ids.has(x.examen));
  if (c) return c;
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
      <th scope="row">${nombreHTML(a.clave)}${f.nombreHoja ? `<br><small>Hoja: «${esc(f.nombreHoja)}»</small>` : ''}</th>
      <td><select data-modelo>${letras.map((l) => `<option ${l === (f.modelo || 'A') ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
      <td data-nota></td><td data-a></td><td data-f></td><td data-b></td><td data-n></td>
      ${hayDes ? `<td><input type="text" inputmode="decimal" class="nota" data-des value="${esc(f.desarrollo ?? '')}" aria-label="Puntos de desarrollo"></td>` : ''}
      <td><input type="text" class="respuestas" data-resp value="${esc(f.respuestas || '')}" autocapitalize="characters" spellcheck="false" aria-label="Respuestas"></td>
    </tr>`;
  };

  marco(`Corregir tablillas · ${etiqueta(m.codigo)}`, `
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
    <p class="ayuda">Respuestas: una letra por pregunta de test, en orden (A, B, C, D; «-» en blanco; «?» dudosa, que cuenta como en blanco hasta que la corrijas). Puedes escribirlas o corregirlas a mano.</p>
    <div class="tabla-notas correccion"><table>
      <thead><tr><th>Alumno</th><th>Modelo</th><th>Nota</th><th>Aciertos</th><th>Fallos</th><th>En blanco</th><th>Nº</th>${hayDes ? '<th>Desarrollo<br><small>puntos</small></th>' : ''}<th>Respuestas</th></tr></thead>
      <tbody>${alumnos.map(fila).join('')}</tbody>
    </table></div>
    <p class="estado-guardado" id="guardado"></p>
    <div id="avisos"></div>
    <div class="botones dos">
      <button class="boton" type="button" id="b-excel">Descargar tabla (Excel)</button>
      <button class="boton secundario" type="button" id="b-calif">Abrir la calificación del examen</button>
    </div>
    <p class="ayuda">La nota se pasa sola a la calificación PE del examen (la misma para el original y sus modelos), que es la que cuenta en el apartado Examen de la evaluación y en sus CE.</p>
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
      X.limpiarRespuestas(f.respuestas).split('').slice(0, r.n).forEach((c, i) => { fila[`P${i + 1}`] = c === '-' ? '' : c; });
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
          Modelo: letraDe(e), Pregunta: n, Correcta: X.LETRAS[p.correcta], CE: p.ce || '',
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

  $('#b-calif').addEventListener('click', async () => { const c = await asegurarCalificacion(fam); ir(`#/calificacion/${c.id}`); });
  window.addEventListener('hashchange', () => { if (reg) guardar.ya(); }, { once: true });
}
