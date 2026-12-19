// Documentos del curso: Cajón desastre (papeles que se firman o se entregan), material de clase por módulo y
// evaluación (que se enlaza con los exámenes) y programaciones completas para consultarlas y buscar en ellas.
// Registro: { tipo: 'documento', carpeta: 'cajon' | 'material' | 'programacion', nombre, mime, tam, texto, ... }.
// El archivo original se cifra en el aparato y se guarda aparte (ver datos.js: guardarArchivo / leerArchivo).
import * as D from './datos.js';
import * as K from './documentos-nucleo.js';
import { extraerTexto } from './material.js';
import { cargarSheetJS } from './exportar.js';
import { esc, modulo, modulos, etiqueta, fechaCorta, grupos, ir, diferido, colorModulo, puntoModulo } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }

const raiz = () => document.getElementById('app');
const $ = (sel) => raiz().querySelector(sel);
const $$ = (sel) => [...raiz().querySelectorAll(sel)];

export const documentos = (carpeta) => D.porTipo('documento').filter((d) => !carpeta || d.carpeta === carpeta);
const examenesDe = (mod) => D.porTipo('examen').filter((x) => x.modulo === mod);
const nombreExamen = (x) => `${x.titulo || 'Examen'}${x.modelo && x.modelo !== 'A' ? ` · modelo ${x.modelo}` : ''}`;

// ---------- Añadir archivos ----------

async function textoDe(archivo) {
  const ext = archivo.name.toLowerCase().split('.').pop();
  try {
    if (ext === 'docx' || ext === 'pdf') {
      const r = await extraerTexto(archivo);
      return { texto: r.texto, paginas: r.paginas };
    }
  } catch (e) {
    // PDF escaneado o casi sin texto: se guarda igual, pero sin texto para buscar.
    return { texto: '', aviso: e.message };
  }
  if (['txt', 'csv', 'md'].includes(ext)) return { texto: await archivo.text() };
  if (['xlsx', 'xls', 'ods'].includes(ext)) {
    try {
      const XLSX = await cargarSheetJS();
      const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
      return { texto: libro.SheetNames.map((h) => `== ${h} ==\n${XLSX.utils.sheet_to_csv(libro.Sheets[h], { FS: ' · ' })}`).join('\n\n') };
    } catch { return { texto: '' }; }
  }
  return { texto: '' };
}

// Guarda cada archivo: el original cifrado y su registro con el texto para buscar. Devuelve los documentos creados.
export async function añadirArchivos(archivos, base, aviso = () => {}) {
  const creados = [];
  const avisos = [];
  for (const [k, f] of [...archivos].entries()) {
    aviso(`Guardando ${f.name} (${k + 1} de ${archivos.length})…`);
    const id = crypto.randomUUID();
    const { texto, paginas, aviso: av } = await textoDe(f);
    if (av) avisos.push(`${f.name}: guardado, pero sin texto para buscar.`);
    const bytes = new Uint8Array(await f.arrayBuffer());
    const subido = await D.guardarArchivo(id, bytes);
    const [d] = await D.guardar({
      tipo: 'documento', id, ...base, nombre: f.name, mime: f.type || '', tam: f.size,
      texto: (texto || '').slice(0, K.LIMITE_TEXTO), ...(paginas ? { paginas } : {}), examenes: [],
    });
    creados.push({ doc: d, subido });
  }
  const sinSubir = creados.filter((c) => !c.subido).length;
  return { creados: creados.map((c) => c.doc), avisos, sinSubir };
}

function textoResultado(r) {
  const n = r.creados.length;
  return `${n} archivo${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'} y cifrado${n === 1 ? '' : 's'}.`
    + (r.sinSubir ? ` ${r.sinSubir} pendiente${r.sinSubir === 1 ? '' : 's'} de subir a la nube (se subirá${r.sinSubir === 1 ? '' : 'n'} al sincronizar).` : '')
    + (r.avisos.length ? ` ${r.avisos.join(' ')}` : '');
}

// ---------- Abrir, descargar, borrar ----------

export async function abrir(d, { descargar = false } = {}) {
  const bytes = await D.leerArchivo(d.id);
  const url = URL.createObjectURL(new Blob([bytes], { type: d.mime || 'application/octet-stream' }));
  const a = document.createElement('a');
  a.href = url;
  if (descargar) a.download = d.nombre; else a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function borrarDocumento(d) {
  // Los exámenes que lo usaban conservan el texto (ya forma parte de su material), solo pierden el enlace.
  const exs = D.porTipo('examen').filter((x) => (x.material || []).some((a) => a.doc === d.id));
  for (const x of exs) x.material = x.material.map((a) => (a.doc === d.id ? { ...a, doc: undefined } : a));
  if (exs.length) await D.guardar(exs);
  await D.borrar(d.id);
  await D.borrarArchivo(d.id);
}

// ---------- Enlazar material con exámenes ----------

export async function enlazar(d, ex) {
  ex.material = (ex.material || []).filter((a) => a.doc !== d.id && !(a.nombre === d.nombre && !a.doc));
  ex.material.push(K.materialDeDocumento(d));
  d.examenes = [...new Set([...(d.examenes || []), ex.id])];
  await D.guardar([ex, d]);
}

export async function desenlazar(d, ex) {
  ex.material = (ex.material || []).filter((a) => a.doc !== d.id);
  d.examenes = (d.examenes || []).filter((x) => x !== ex.id);
  await D.guardar([ex, d]);
}

// ---------- Trozos de pantalla ----------

function filaDocumento(d, { conEnlaces = false, consulta = '' } = {}) {
  const exs = conEnlaces ? (d.examenes || []).map((id) => D.obtener(id)).filter(Boolean) : [];
  const extra = [
    K.tipoArchivo(d.nombre, d.mime), K.tamañoTexto(d.tam), d.creado ? fechaCorta(d.creado.slice(0, 10)) : '',
    d.categoria, d.grupo ? (grupos().find((g) => g.codigo === d.grupo)?.nombre || d.grupo) : '',
    d.carpeta === 'material' && d.ev ? `${d.ev}.ª ev.` : '',
    d.texto ? '' : 'sin texto para buscar',
  ].filter(Boolean).join(' · ');
  return `<li class="doc" data-doc="${esc(d.id)}">
    <a class="crece" href="#/documento/${esc(d.id)}${consulta ? `?q=${encodeURIComponent(consulta)}` : ''}"><strong>${esc(d.nombre)}</strong><span class="sub">${esc(extra)}</span>${d.descripcion ? `<span class="sub">${esc(d.descripcion)}</span>` : ''}
      ${exs.length ? `<span class="sub">Enlazado a: ${exs.map((x) => esc(nombreExamen(x))).join(', ')}</span>` : ''}</a>
    <span class="acciones-doc"><button type="button" class="boton mini secundario" data-abrir>Abrir</button><button type="button" class="boton mini secundario" data-bajar>Descargar</button></span>
  </li>`;
}

function resultadosHTML(res, consulta) {
  if (!res.length) return '<p class="vacio">No hay documentos con esas palabras.</p>';
  return `<ul class="lista-resultados">${res.map(({ doc, fragmentos }) => `<li><a href="#/documento/${esc(doc.id)}?q=${encodeURIComponent(consulta)}"><strong>${esc(doc.nombre)}</strong>
    <span class="sub">${esc(K.CARPETAS[doc.carpeta] || '')}${doc.modulo ? ` · ${esc(etiqueta(doc.modulo))}` : ''}${doc.ev ? ` · ${doc.ev}.ª ev.` : ''}</span>
    ${fragmentos.map((f) => `<span class="fragmento">${esc(f.antes)}<mark>${esc(f.marca)}</mark>${esc(f.despues)}</span>`).join('')}</a></li>`).join('')}</ul>`;
}

function activarFilas() {
  $$('[data-doc]').forEach((li) => {
    const d = () => D.obtener(li.dataset.doc);
    li.querySelector('[data-abrir]')?.addEventListener('click', () => abrir(d()).catch((e) => alert(e.message)));
    li.querySelector('[data-bajar]')?.addEventListener('click', () => abrir(d(), { descargar: true }).catch((e) => alert(e.message)));
  });
}

async function avisoPendientes() {
  const n = await D.archivosSinSubir();
  return n ? `<p class="mensaje aviso">${n} archivo${n === 1 ? '' : 's'} guardado${n === 1 ? '' : 's'} solo en este aparato, pendiente${n === 1 ? '' : 's'} de subir a la nube. ${esc(D.infoSync().aviso || 'Se subirán al sincronizar con conexión.')}</p>` : '';
}

const ayudaCifrado = '<p class="ayuda">Cada archivo se cifra en este aparato antes de guardarlo y subirlo: en Supabase solo queda un bloque ilegible. Del Word y del PDF con texto se guarda también el texto, para poder buscar.</p>';

// ---------- Cajón desastre ----------

let consultaCajon = '';
export async function vistaCajon(q = {}) {
  const cat = q.cat || '';
  const todos = documentos('cajon').sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
  const categorias = [...new Set([...K.CATEGORIAS_CAJON, ...todos.map((d) => d.categoria).filter(Boolean)])];
  const usadas = [...new Set(todos.map((d) => d.categoria).filter(Boolean))];
  const lista = todos.filter((d) => !cat || d.categoria === cat);
  marco('Cajón desastre', `
    ${await avisoPendientes()}
    <details class="tarjeta plegable" ${todos.length ? '' : 'open'}>
      <summary>Añadir papeles</summary>
      <div class="formulario">
        <label class="campo"><span>Categoría</span><input type="text" id="c-cat" list="l-cat" value="${esc(cat)}" placeholder="Firmas, Listados de alumnos…"><datalist id="l-cat">${categorias.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="campo"><span>Grupo</span><select id="c-grupo"><option value="">Los dos / ninguno</option>${grupos().map((g) => `<option value="${esc(g.codigo)}">${esc(g.nombre)}</option>`).join('')}</select></label>
        <label class="campo"><span>Descripción (opcional)</span><input type="text" id="c-desc" placeholder="Ej.: autorización salida a la granja, firmada"></label>
        <label class="boton archivo">Elegir archivos (PDF, fotos, Word, Excel…)<input type="file" id="i-cajon" multiple hidden></label>
        <p class="ayuda" id="a-cajon" style="margin-top:10px"></p>
        ${ayudaCifrado}
      </div>
    </details>
    <label class="campo buscador"><span>Buscar en el cajón</span><input type="search" id="b-buscar" value="${esc(consultaCajon)}" placeholder="Palabras del nombre, la descripción o el texto"></label>
    <div id="res-busqueda"></div>
    ${usadas.length ? `<div class="chips"><a class="chip ${cat ? '' : 'activo'}" href="#/cajon">Todo (${todos.length})</a>${usadas.map((c) => `<a class="chip ${c === cat ? 'activo' : ''}" href="#/cajon?cat=${encodeURIComponent(c)}">${esc(c)} (${todos.filter((d) => d.categoria === c).length})</a>`).join('')}</div>` : ''}
    <div id="lista-docs">${lista.length ? `<ul class="lista-docs">${lista.map((d) => filaDocumento(d)).join('')}</ul>` : '<p class="vacio">Todavía no hay papeles en el cajón.</p>'}</div>
  `, { volver: '#/ajustes', pestana: 'ajustes' });
  activarFilas();
  const buscarYa = () => {
    consultaCajon = $('#b-buscar').value;
    const hay = K.terminos(consultaCajon).length;
    $('#res-busqueda').innerHTML = hay ? resultadosHTML(K.buscar(todos, consultaCajon), consultaCajon) : '';
    $('#lista-docs').hidden = !!hay;
  };
  $('#b-buscar').addEventListener('input', diferido(buscarYa, 250));
  if (consultaCajon) buscarYa();
  $('#i-cajon').addEventListener('change', async (e) => {
    const base = { carpeta: 'cajon', categoria: $('#c-cat').value.trim(), grupo: $('#c-grupo').value, descripcion: $('#c-desc').value.trim() };
    try {
      const r = await añadirArchivos(e.target.files, base, (t) => { $('#a-cajon').textContent = t; });
      await vistaCajon(base.categoria ? { cat: base.categoria } : {});
      $('#a-cajon') ? ($('#a-cajon').textContent = textoResultado(r)) : alert(textoResultado(r));
    } catch (err) { $('#a-cajon').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; }
  });
}

// ---------- Material de clase por módulo y evaluación ----------

export async function vistaMaterial(codigo, q = {}) {
  const mods = modulos();
  const m = modulo(codigo) || mods[0];
  if (!m) { marco('Material de clase', '<p class="vacio">No hay módulos.</p>', { volver: '#/ajustes' }); return; }
  const ev = Number(q.ev) || 1;
  const docs = documentos('material').filter((d) => d.modulo === m.codigo && Number(d.ev) === ev).sort((a, b) => String(a.creado).localeCompare(String(b.creado)));
  const exs = examenesDe(m.codigo).sort((a, b) => (Number(a.ev) === ev ? 0 : 1) - (Number(b.ev) === ev ? 0 : 1) || String(a.titulo).localeCompare(String(b.titulo)));
  marco(`Material · ${etiqueta(m.codigo)}`, `
    <div class="segmento">${mods.map((x) => `<a href="#/material/${esc(x.codigo)}?ev=${ev}" data-color="${colorModulo(x.codigo)}" class="${x.codigo === m.codigo ? 'activo' : ''}">${puntoModulo(x.codigo)}${esc(etiqueta(x.codigo))}</a>`).join('')}</div>
    <div class="segmento">${Array.from({ length: m.evaluaciones || 3 }, (_, i) => i + 1).map((n) => `<a href="#/material/${esc(m.codigo)}?ev=${n}" class="${n === ev ? 'activo' : ''}">${n}.ª ev.</a>`).join('')}</div>
    <p class="ayuda">Ve metiendo aquí los temas, apuntes y presentaciones según los des. Luego enlázalos con el examen: su texto entra en la petición a Claude para escribir las preguntas. También puedes elegirlos desde la pantalla del examen.</p>
    ${await avisoPendientes()}
    <div class="tarjeta">
      <label class="boton archivo">Añadir material de la ${ev}.ª ev.<input type="file" id="i-mat" multiple hidden></label>
      <p class="ayuda" id="a-mat" style="margin-top:10px">Para que entre en la petición a Claude tiene que ser un Word (.docx) o un PDF con texto. Fotos y PDF escaneados se guardan, pero hay que adjuntarlos en el chat.</p>
    </div>
    ${docs.length ? `<ul class="lista-docs">${docs.map((d) => `${filaDocumento(d, { conEnlaces: true })}
      ${exs.length ? `<li class="enlazar"><label>Enlazar con <select data-enlazar="${esc(d.id)}"><option value="">elige examen…</option>${exs.map((x) => `<option value="${esc(x.id)}" ${(d.examenes || []).includes(x.id) ? 'disabled' : ''}>${esc(nombreExamen(x))} (${x.ev ? `${x.ev}.ª ev.` : ''})</option>`).join('')}</select></label>
        ${(d.examenes || []).map((id) => D.obtener(id)).filter(Boolean).map((x) => `<button type="button" class="boton mini secundario" data-desenlazar="${esc(d.id)}" data-ex="${esc(x.id)}">Quitar de ${esc(nombreExamen(x))}</button>`).join('')}</li>` : ''}`).join('')}</ul>`
      : `<p class="vacio">No hay material de la ${ev}.ª evaluación de ${esc(etiqueta(m.codigo))}.</p>`}
    ${exs.length ? '' : '<p class="ayuda">Este módulo aún no tiene exámenes: crea el examen en Más → Exámenes y luego enlaza aquí su material.</p>'}
  `, { volver: '#/ajustes', pestana: 'ajustes' });
  activarFilas();
  $('#i-mat').addEventListener('change', async (e) => {
    try {
      const r = await añadirArchivos(e.target.files, { carpeta: 'material', modulo: m.codigo, ev }, (t) => { $('#a-mat').textContent = t; });
      await vistaMaterial(m.codigo, { ev });
      $('#a-mat').textContent = textoResultado(r);
    } catch (err) { $('#a-mat').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; }
  });
  $$('[data-enlazar]').forEach((s) => s.addEventListener('change', async () => {
    if (!s.value) return;
    const d = D.obtener(s.dataset.enlazar);
    if (!d.texto && !confirm('Este archivo no tiene texto (foto o PDF escaneado): no entrará en la petición a Claude, tendrás que adjuntarlo en el chat. ¿Enlazarlo igualmente?')) { s.value = ''; return; }
    await enlazar(d, D.obtener(s.value));
    vistaMaterial(m.codigo, { ev });
  }));
  $$('[data-desenlazar]').forEach((b) => b.addEventListener('click', async () => {
    await desenlazar(D.obtener(b.dataset.desenlazar), D.obtener(b.dataset.ex));
    vistaMaterial(m.codigo, { ev });
  }));
}

// ---------- Programaciones completas ----------

let consultaProg = '';
export async function vistaProgramaciones() {
  const mods = modulos();
  const docs = documentos('programacion');
  marco('Programaciones', `
    <p class="ayuda">El documento completo de la programación de cada módulo, para consultarlo y buscar en él. La app sigue calculando las notas con los RA, CE y pesos de «Módulos, RA y CE»; este documento es para leer.</p>
    ${await avisoPendientes()}
    <label class="campo buscador"><span>Buscar en las programaciones</span><input type="search" id="b-prog" value="${esc(consultaProg)}" placeholder="Ej.: recuperación, «faltas de asistencia», 4.c"></label>
    <div id="res-prog"></div>
    ${mods.map((m) => {
      const ds = docs.filter((d) => d.modulo === m.codigo).sort((a, b) => String(b.creado).localeCompare(String(a.creado)));
      return `<section class="tarjeta">
        <div class="titulo">${esc(etiqueta(m.codigo))} · ${esc(m.nombre)}</div>
        ${ds.length ? `<ul class="lista-docs">${ds.map((d) => filaDocumento(d)).join('')}</ul>` : '<p class="vacio">Sin documento.</p>'}
        <label class="boton secundario archivo">${ds.length ? 'Añadir otro documento' : 'Subir la programación'} (Word o PDF)<input type="file" data-prog="${esc(m.codigo)}" accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label>
        <p class="ayuda" style="margin-top:10px" data-aviso-prog="${esc(m.codigo)}"></p>
      </section>`;
    }).join('')}
    ${ayudaCifrado}
  `, { volver: '#/ajustes', pestana: 'ajustes' });
  activarFilas();
  const buscarYa = () => {
    consultaProg = $('#b-prog').value;
    $('#res-prog').innerHTML = K.terminos(consultaProg).length ? resultadosHTML(K.buscar(docs, consultaProg, { max: 5 }), consultaProg) : '';
  };
  $('#b-prog').addEventListener('input', diferido(buscarYa, 250));
  if (consultaProg) buscarYa();
  $$('[data-prog]').forEach((inp) => inp.addEventListener('change', async (e) => {
    const cod = inp.dataset.prog;
    const av = $(`[data-aviso-prog="${cod}"]`);
    try {
      const r = await añadirArchivos(e.target.files, { carpeta: 'programacion', modulo: cod }, (t) => { av.textContent = t; });
      await vistaProgramaciones();
      $(`[data-aviso-prog="${cod}"]`).textContent = textoResultado(r);
    } catch (err) { av.innerHTML = `<span class="vencido">${esc(err.message)}</span>`; }
  }));
}

// ---------- Ficha de un documento ----------

export async function vistaDocumento(id, q = {}) {
  const d = D.obtener(id);
  const volver = !d ? '#/ajustes' : d.carpeta === 'cajon' ? '#/cajon' : d.carpeta === 'material' ? `#/material/${d.modulo}?ev=${d.ev || 1}` : '#/programaciones';
  if (!d) { marco('Documento', '<p class="vacio">Este documento ya no existe.</p>', { volver }); return; }
  const consulta = q.q || '';
  const exs = d.carpeta === 'material' ? examenesDe(d.modulo) : [];
  const veces = consulta ? K.marcarTexto(d.texto, consulta).filter((t) => t.marca).length : 0;
  marco(K.CARPETAS[d.carpeta] || 'Documento', `
    <div class="tarjeta formulario">
      <label class="campo"><span>Nombre</span><input type="text" id="d-nombre" value="${esc(d.nombre)}"></label>
      ${d.carpeta === 'cajon' ? `<label class="campo"><span>Categoría</span><input type="text" id="d-cat" list="l-cat" value="${esc(d.categoria || '')}"><datalist id="l-cat">${K.CATEGORIAS_CAJON.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></label>
        <label class="campo"><span>Grupo</span><select id="d-grupo"><option value="">Los dos / ninguno</option>${grupos().map((g) => `<option value="${esc(g.codigo)}" ${d.grupo === g.codigo ? 'selected' : ''}>${esc(g.nombre)}</option>`).join('')}</select></label>` : ''}
      ${d.carpeta === 'material' ? `<label class="campo"><span>Evaluación</span><select id="d-ev">${[1, 2, 3].map((n) => `<option value="${n}" ${Number(d.ev) === n ? 'selected' : ''}>${n}.ª ev.</option>`).join('')}</select></label>` : ''}
      <label class="campo"><span>Descripción</span><input type="text" id="d-desc" value="${esc(d.descripcion || '')}"></label>
      <p class="sub">${esc([K.tipoArchivo(d.nombre, d.mime), K.tamañoTexto(d.tam), d.paginas ? `${d.paginas} págs.` : '', d.creado ? `añadido el ${fechaCorta(d.creado.slice(0, 10))}` : '', d.modulo ? etiqueta(d.modulo) : ''].filter(Boolean).join(' · '))}</p>
      <div class="botones dos"><button class="boton" type="button" id="b-abrir">Abrir el original</button><button class="boton secundario" type="button" id="b-bajar">Descargar</button></div>
      <p class="estado-guardado" id="guardado">Se guarda solo.</p>
    </div>
    ${d.carpeta === 'material' ? `<h2>Exámenes</h2><div class="tarjeta">${exs.length ? exs.map((x) => `<label class="campo-check"><input type="checkbox" data-ex="${esc(x.id)}" ${(d.examenes || []).includes(x.id) ? 'checked' : ''}> ${esc(nombreExamen(x))}${x.ev ? ` · ${x.ev}.ª ev.` : ''}</label>`).join('') : '<p class="vacio">Este módulo no tiene exámenes todavía.</p>'}
      <p class="ayuda">Marcado = su texto entra en la petición de preguntas de ese examen.${d.texto ? '' : ' Este archivo no tiene texto: adjúntalo en el chat.'}</p></div>` : ''}
    <h2>Texto</h2>
    ${d.texto ? `<label class="campo buscador"><span>Buscar en este documento</span><input type="search" id="d-buscar" value="${esc(consulta)}" placeholder="Palabras a buscar"></label>
      <p class="ayuda" id="d-veces">${consulta ? `${veces} aparicion${veces === 1 ? '' : 'es'}${veces ? ' (marcadas en amarillo; la primera, más abajo)' : ''}.` : ''}</p>
      <div class="texto-doc" id="d-texto">${textoMarcado(d.texto, consulta)}</div>`
      : '<p class="vacio">Este archivo no tiene texto que la app pueda leer (foto, PDF escaneado u otro formato). Ábrelo para verlo.</p>'}
    <h2>Borrar</h2>
    <div class="tarjeta"><button class="boton peligro" type="button" id="b-borrar">Borrar este documento</button>
      <p class="ayuda">Se borra el original de este aparato y de la nube.${(d.examenes || []).length ? ' Los exámenes enlazados conservan el texto que ya tenían.' : ''}</p></div>
  `, { volver, pestana: 'ajustes' });
  const guardar = diferido(async () => { await D.guardar(d); $('#guardado') && ($('#guardado').textContent = 'Guardado.'); }, 500);
  const campo = (sel, prop, conv = (v) => v) => $(sel)?.addEventListener('input', (e) => { d[prop] = conv(e.target.value); guardar(); });
  campo('#d-nombre', 'nombre', (v) => v.trim() || d.nombre);
  campo('#d-cat', 'categoria', (v) => v.trim());
  campo('#d-desc', 'descripcion', (v) => v.trim());
  $('#d-grupo')?.addEventListener('change', (e) => { d.grupo = e.target.value; guardar(); });
  $('#d-ev')?.addEventListener('change', (e) => { d.ev = Number(e.target.value); guardar(); });
  $('#b-abrir').addEventListener('click', () => abrir(d).catch((e) => alert(e.message)));
  $('#b-bajar').addEventListener('click', () => abrir(d, { descargar: true }).catch((e) => alert(e.message)));
  $$('[data-ex]').forEach((c) => c.addEventListener('change', async () => {
    const ex = D.obtener(c.dataset.ex);
    if (c.checked) await enlazar(d, ex); else await desenlazar(d, ex);
    $('#guardado').textContent = 'Guardado.';
  }));
  $('#d-buscar')?.addEventListener('input', diferido(() => ir(`#/documento/${d.id}?q=${encodeURIComponent($('#d-buscar').value)}`), 500));
  if (consulta) setTimeout(() => $('#d-texto mark')?.scrollIntoView({ block: 'center' }), 50);
  if (consulta && $('#d-buscar')) { const i = $('#d-buscar'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
  $('#b-borrar').addEventListener('click', async () => {
    if (!confirm(`¿Borrar «${d.nombre}»? No se puede deshacer.`)) return;
    await borrarDocumento(d);
    ir(volver);
  });
}

function textoMarcado(texto, consulta) {
  return K.marcarTexto(texto, consulta).map((t) => (t.marca ? `<mark>${esc(t.texto)}</mark>` : esc(t.texto))).join('');
}
