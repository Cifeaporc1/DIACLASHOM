// Nota por apartados: Examen 45 % · Prácticas 20 % · Libreta 10 % · CIFEAFARM 10 % · Faltas y actitud 15 % (los pesos, en notas.js).
// Pantalla de cada evaluación (todos los alumnos) y detalle de un alumno, con nota a mano y aclaración en cada apartado.
// Luis elige, por módulo y evaluación, si al boletín va este cálculo o el de CE y RA.
import * as D from './datos.js';
import * as N from './notas.js';
import { revisionesAlumno } from './calificar.js';
import { repararCalificaciones } from './correccion.js';
import { esc, num, fechaCorta, modulo, modulos, alumnosDe, alumno, listas, ir, diferido, evTexto, etiqueta, nombre, nombreHTML, colorModulo, puntoModulo } from './util.js';

let marco = null;
export function configurar(opciones) {
  marco = opciones.marco;
}

const raiz = () => document.getElementById('app');
const $ = (sel) => raiz().querySelector(sel);
const $$ = (sel) => [...raiz().querySelectorAll(sel)];
const fmt = (v, d = 2) => (v === null || v === undefined ? '—' : num(Math.round(v * 10 ** d) / 10 ** d));
const ctx = () => N.contexto(D.porTipo, listas());
const ahoraTexto = () => new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
const pctTexto = (p) => `${Math.round(p * 100)} %`;

// Un solo registro por módulo y evaluación, aunque se escriba deprisa en varias casillas.
const pendientes = new Map();
function asegurarRegistro(m, ev) {
  const k = `${m.codigo}|${ev}`;
  const existente = D.porTipo('apartados').find((x) => x.modulo === m.codigo && Number(x.ev) === Number(ev));
  if (existente) { existente.filas = existente.filas || {}; return Promise.resolve(existente); }
  if (!pendientes.has(k)) pendientes.set(k, crearRegistro(m, ev).finally(() => pendientes.delete(k)));
  return pendientes.get(k);
}
async function crearRegistro(m, ev) {
  let r = D.porTipo('apartados').find((x) => x.modulo === m.codigo && Number(x.ev) === Number(ev));
  if (!r) [r] = await D.guardar({ tipo: 'apartados', modulo: m.codigo, ev: Number(ev), boletin: 'ce', filas: {} });
  r.filas = r.filas || {};
  return r;
}

// Lo que vale ahora un apartado común del alumno (el suyo o el del módulo con el que comparte), para no perder nada al copiarlo.
function comunActual(m, ev, clave, c, id) {
  const p = N.notaApartados(m, ev, clave, c).partes.find((x) => x.id === id);
  const a = {};
  if (p.manual !== null) a.nota = p.manual;
  if (p.aclaracion) a.aclaracion = p.aclaracion;
  return a;
}

// Actitud y CIFEAFARM comunes (1.º): la nota puesta a mano en un módulo se copia a los que comparten prácticas con él.
async function copiarComun(m, ev, reg, claves, id) {
  const otros = N.modulosComunes(m.codigo, modulos()).filter((c) => c !== m.codigo).map(modulo).filter(Boolean);
  for (const om of otros) {
    const r = await asegurarRegistro(om, ev);
    for (const clave of claves) {
      const parte = reg.filas?.[clave]?.[id];
      const fl = (r.filas[clave] = r.filas[clave] || {});
      if (parte && Object.keys(parte).length) fl[id] = { ...parte }; else delete fl[id];
    }
    await D.guardar(r);
  }
}

function marcasDeModulo(codigoModulo, clave) {
  const r = { destaca: 0, mal: 0, ausente: 0 };
  for (const s of D.porTipo('sesion')) if (s.modulos?.includes(codigoModulo) && s.marcas?.[clave]) r[s.marcas[clave]]++;
  return r;
}

const celdaParte = (p) => `${fmt(p.valor)}${p.manual !== null ? '<small title="Nota puesta a mano">✎</small>' : ''}${p.aclaracion ? '<small title="Tiene aclaración">ⓘ</small>' : ''}`;
const claseBajo = (v) => (v !== null && v !== undefined && v < 5 ? 'bajo' : '');

// ---------- Pantalla de la evaluación ----------

let reparadas = false;
export function vistaEvaluacion(codigoModulo, q) {
  if (!reparadas && D.porTipo('calificacion').some((x) => x.examen && (x.instrumento !== 'PE' || !x.notaUnica || !(x.ces || []).length))) {
    reparadas = true;
    repararCalificaciones().then(() => vistaEvaluacion(codigoModulo, q));
    return;
  }
  const mods = modulos();
  const m = modulo(codigoModulo) || mods[0];
  let ev = Number(q.ev || 1);
  if (ev > m.evaluaciones) ev = 1;
  const c = ctx();
  const modelo = N.modeloBoletin(m, ev, c);
  const partes = N.partesDe(m, ev);
  const filas = alumnosDe(m.grupo).map((a) => ({ a, b: N.notaBoletin(m, ev, a.clave, c) }));
  const ruta = (mod, e) => `#/evaluacion/${esc(mod)}?ev=${e}`;

  marco(`Evaluación · ${etiqueta(m.codigo)}`, `
    <div class="segmento">${mods.map((x) => `<a href="${ruta(x.codigo, 1)}" data-color="${colorModulo(x.codigo)}" class="${x.codigo === m.codigo ? 'activo' : ''}">${puntoModulo(x.codigo)}${esc(etiqueta(x.codigo))}</a>`).join('')}</div>
    <div class="segmento">${Array.from({ length: m.evaluaciones }, (_, i) => i + 1).map((n) => `<a href="${ruta(m.codigo, n)}" class="${n === ev ? 'activo' : ''}">${evTexto(n)}</a>`).join('')}</div>
    <div class="tarjeta">
      <p class="ayuda" style="margin:0 0 8px">${partes.map((p) => `${esc(p.nombre)} ${pctTexto(p.peso)}`).join(' · ')}. Las prácticas incluyen trabajos y observación directa${N.conCifeafarm(m, ev) ? '. CIFEAFARM se calcula en <a href="#/cifeafarm">Uso de CIFEAFARM</a>' : ', y también el uso de CIFEAFARM (reparto anterior a enero de 2027)'}. «Faltas y actitud» la pones tú en la tabla.</p>
      <div class="campo" style="margin:0"><span>Al boletín de la ${evTexto(ev)} de ${esc(etiqueta(m.codigo))} va</span>
        <div class="segmento" style="margin:4px 0 0">${Object.entries(N.MODELOS).map(([k, t]) => `<button type="button" data-modelo="${k}" class="${k === modelo ? 'activo' : ''}">${esc(t)}</button>`).join('')}</div>
      </div>
      <p class="estado-guardado" id="guardado"></p>
    </div>
    <p class="ayuda" id="aviso-modelo"><strong>Al boletín va el ${esc(N.MODELOS[modelo].toLowerCase())}.</strong> ${modelo === 'apartados' ? 'La tabla enseña cada apartado; la nota por CE y RA sigue calculándose para comparar.' : 'La tabla enseña los RA de la evaluación; la nota por apartados sigue calculándose para comparar.'}</p>
    ${(() => { const d = N.diagnosticoExamenes(m, ev, c); return d.length ? `<div class="mensaje aviso">Examen teórico que no cuenta en esta evaluación:<ul>${d.map((x) => `<li><strong>${esc(x.titulo)}</strong>: ${esc(x.motivo)}.</li>`).join('')}</ul></div>` : ''; })()}
    ${modelo === 'apartados' ? `<div class="tabla-notas resumen"><table>
      <thead><tr><th>Alumno</th><th>Boletín</th>${partes.map((p) => `<th>${esc(p.nombre)}<br><small>${pctTexto(p.peso)}</small></th>`).join('')}<th>Por apartados</th><th>Por CE/RA<br><small>comparar</small></th></tr></thead>
      <tbody>${filas.map(({ a, b }) => {
        const act = b.ap.partes.find((p) => p.id === 'actitud');
        return `<tr data-clave="${esc(a.clave)}">
        <th scope="row"><a href="#/apartados-alumno/${esc(m.codigo)}/${esc(a.clave)}?ev=${ev}">${nombreHTML(a.clave)}</a></th>
        <td data-bol class="${b.boletin !== null && b.boletin < 5 ? 'bajo' : ''}"><strong>${b.boletinTexto}</strong></td>
        ${b.ap.partes.filter((p) => p.id !== 'actitud').map((p) => `<td class="${claseBajo(p.valor)}">${celdaParte(p)}</td>`).join('')}
        <td><input type="text" inputmode="decimal" class="nota" data-actitud="${esc(a.clave)}" value="${esc(act.manual ?? '')}" aria-label="Faltas y actitud de ${esc(a.clave)}" title="Faltas sin justificar en la ${evTexto(ev)}: ${num(act.faltasEv.injustificadas)} h"><small data-faltas>${act.faltasEv.injustificadas ? `${num(act.faltasEv.injustificadas)} h` : ''}</small></td>
        <td data-ap class="calc ${claseBajo(b.ap.real)}">${fmt(b.ap.real)}${b.ap.real !== null && !b.ap.completa ? '<small>*</small>' : ''}</td>
        <td data-ce class="${claseBajo(b.ce.real)}">${fmt(b.ce.real)}</td>
      </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="tabla-notas resumen"><table>
      <thead><tr><th>Alumno</th><th>Boletín</th><th>Por CE/RA</th>${m.ra.filter((r) => r.ev === ev).map((r) => `<th>${esc(r.codigo)}</th>`).join('')}<th>Ajuste</th><th>Por apartados<br><small>comparar</small></th></tr></thead>
      <tbody>${filas.map(({ a, b }) => `<tr data-clave="${esc(a.clave)}">
        <th scope="row"><a href="#/nota-alumno/${esc(m.codigo)}/${esc(a.clave)}?ev=${ev}">${nombreHTML(a.clave)}</a></th>
        <td data-bol class="${b.boletin !== null && b.boletin < 5 ? 'bajo' : ''}"><strong>${b.boletinTexto}</strong></td>
        <td class="${claseBajo(b.ce.real)}"><strong>${fmt(b.ce.real)}</strong></td>
        ${b.ce.ras.map((r) => `<td class="${claseBajo(r.valor)}">${fmt(r.valor, 1)}</td>`).join('')}
        <td>${b.ce.ajuste ? (b.ce.ajuste > 0 ? '+' : '') + fmt(b.ce.ajuste, 1) : ''}</td>
        <td class="${claseBajo(b.ap.real)}"><a href="#/apartados-alumno/${esc(m.codigo)}/${esc(a.clave)}?ev=${ev}">${fmt(b.ap.real)}</a>${b.ap.real !== null && !b.ap.completa ? '<small>*</small>' : ''}</td>
      </tr>`).join('')}</tbody>
    </table></div>`}
    <p class="ayuda">✎ nota puesta a mano · ⓘ tiene aclaración · * provisional (falta algún apartado; se calcula con los que hay). NE: más faltas del límite (${num(N.limiteFaltas(m))} h) o libreta sin entregar. Toca un alumno para ver de dónde sale cada apartado, cambiar notas y poner aclaraciones.</p>
    <div class="botones dos">
      <a class="boton secundario" href="#/notas">Volver a Notas</a>
      <a class="boton secundario" href="#/final/${esc(m.codigo)}">Nota final y recuperaciones</a>
    </div>
  `, { volver: '#/notas', pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  let reg = null;
  const tocadas = new Set();
  const guardar = diferido(async () => {
    await D.guardar(reg);
    if (tocadas.size) { await copiarComun(m, ev, reg, [...tocadas], 'actitud'); tocadas.clear(); }
    aviso.textContent = `Guardado ${ahoraTexto()}.`;
  }, 600);

  $$('[data-modelo]').forEach((b) => b.addEventListener('click', async () => {
    reg = await asegurarRegistro(m, ev);
    reg.boletin = b.dataset.modelo;
    await D.guardar(reg);
    vistaEvaluacion(m.codigo, { ev });
  }));
  $$('[data-actitud]').forEach((inp) => inp.addEventListener('input', async () => {
    const v = N.aNumero(inp.value);
    const valido = inp.value === '' || (v !== null && v >= 0 && v <= 10);
    inp.classList.toggle('invalido', !valido);
    if (!valido) return;
    reg = await asegurarRegistro(m, ev);
    const clave = inp.dataset.actitud;
    const fl = (reg.filas[clave] = reg.filas[clave] || {});
    fl.actitud = { ...(fl.actitud?.nota !== undefined ? fl.actitud : { ...comunActual(m, ev, clave, ctx(), 'actitud'), ...(fl.actitud || {}) }) };
    if (inp.value === '') delete fl.actitud.nota; else fl.actitud.nota = v;
    tocadas.add(clave);
    const b = N.notaBoletin(m, ev, clave, ctx());
    const tr = inp.closest('tr');
    tr.querySelector('[data-ap]').innerHTML = `${fmt(b.ap.real)}${b.ap.real !== null && !b.ap.completa ? '<small>*</small>' : ''}`;
    tr.querySelector('[data-ap]').className = `calc ${claseBajo(b.ap.real)}`;
    tr.querySelector('[data-bol]').innerHTML = `<strong>${b.boletinTexto}</strong>`;
    guardar();
  }));
  $$('[data-actitud]').forEach((inp, k, todos) => inp.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    todos[k + 1]?.focus();
  }));
  window.addEventListener('hashchange', () => { if (reg) guardar.ya(); }, { once: true });
}

// ---------- Detalle de un alumno ----------

function detalleParte(p, m, clave, ev) {
  if (p.id === 'examen') {
    return p.items.length
      ? `<ul class="lista">${p.items.map((x) => `<li><span class="crece">${esc(fechaCorta(x.fecha))} · ${esc(x.titulo)}: <strong>${fmt(x.valor)}</strong>
          <span class="sub">RA ${x.ras.map(esc).join(', ') || '—'} · CE ${x.ces.map(esc).join(', ') || '—'}${x.comentario ? ` · ${esc(x.comentario)}` : ''}</span></span><a class="enlace" href="#/calificacion/${esc(x.id)}">Abrir</a></li>`).join('')}</ul>`
      : '<p class="vacio">No hay pruebas escritas de esta evaluación.</p>';
  }
  if (p.id === 'practicas') {
    return p.items.length
      ? `<ul class="lista">${p.items.map((x) => `<li><span class="crece">${esc(fechaCorta(x.fecha))} · ${esc(x.tipo === 'practica' ? x.motivo : `${x.titulo} (${x.motivo})`)}: <strong>${fmt(x.valor)}</strong>${x.peso === 2 ? ' ×2' : ''}
          <span class="sub">CE ${x.ces.map(esc).join(', ')}${x.comentario ? ` · ${esc(x.comentario)}` : ''}</span></span><a class="enlace" href="#/${x.tipo === 'practica' ? 'practica' : 'calificacion'}/${esc(x.id)}">Abrir</a></li>`).join('')}</ul>`
      : '<p class="vacio">No hay prácticas ni trabajos de esta evaluación.</p>';
  }
  if (p.id === 'libreta') {
    if (p.noEntregada) return '<p class="mensaje aviso" style="margin:0">No la ha entregado. La libreta es imprescindible: la evaluación es NE salvo que pongas tú la nota de la libreta.</p>';
    if (p.entregada === null) return '<p class="vacio">Sin datos de la libreta de esta evaluación.</p>';
    return `<ul class="lista">${p.items.map((x) => `<li><span class="crece">${esc(x.nombre)} <small>(${pctTexto(x.peso)})</small></span><strong>${fmt(x.valor)}</strong></li>`).join('')}</ul>${p.comentario ? `<p class="sub">${esc(p.comentario)}</p>` : ''}`;
  }
  if (p.id === 'cifeafarm') {
    return p.items.length
      ? `<ul class="lista">${p.items.map((x) => `<li><span class="crece">${esc(fechaCorta(x.fecha))} · ${esc(x.titulo)}: <strong>${fmt(x.valor)}</strong>
          <span class="sub">${esc(x.comentario)}</span></span><a class="enlace" href="#/calificacion/${esc(x.id)}">Abrir</a></li>`).join('')}</ul>`
      : '<p class="vacio">Sin nota de CIFEAFARM en esta evaluación. Se crea en <a href="#/cifeafarm">Uso de CIFEAFARM</a>.</p>';
  }
  const marcas = marcasDeModulo(m.codigo, clave);
  const rv = revisionesAlumno(clave);
  return `<p class="ayuda" style="margin:0">Faltas en la ${evTexto(ev)}: <strong>${num(p.faltasEv.injustificadas)} h sin justificar</strong> y ${num(p.faltasEv.justificadas)} h justificadas. En el curso: ${num(p.faltas.total)} h de ${num(p.faltas.limite)} h de límite.
    Sesiones: <strong>+${marcas.destaca}</strong> destaca · <strong>−${marcas.mal}</strong> comportamiento · <strong>∅${marcas.ausente}</strong> no estaba.${rv.length ? ` Libreta pedida sin avisar: ${rv.map((x) => `${esc(fechaCorta(x.fecha))} ${x.alDia ? 'al día' : 'no al día'}`).join(' · ')}.` : ''}</p>`;
}

function textoReclamacion(m, clave, ev, b) {
  const l = [`${nombre(clave)} · ${etiqueta(m.codigo)} ${m.nombre} · ${evTexto(ev)}`, ''];
  for (const p of b.ap.partes) {
    l.push(`${p.nombre} (${pctTexto(p.peso)}): ${fmt(p.valor)}${p.manual !== null ? ` (puesta a mano; calculada ${fmt(p.calculada)})` : ''}`);
    if (p.id === 'examen') p.items.forEach((x) => l.push(`  - ${fechaCorta(x.fecha)} ${x.titulo}: ${fmt(x.valor)} · RA ${x.ras.join(', ')} · CE ${x.ces.join(', ')}`));
    if (p.id === 'practicas') p.items.forEach((x) => l.push(`  - ${fechaCorta(x.fecha)} ${x.tipo === 'practica' ? x.motivo : x.titulo}: ${fmt(x.valor)}${x.peso === 2 ? ' (cuenta doble)' : ''}`));
    if (p.id === 'cifeafarm') p.items.forEach((x) => l.push(`  - ${fechaCorta(x.fecha)} ${x.titulo}: ${fmt(x.valor)}${x.comentario ? ` · ${x.comentario}` : ''}`));
    if (p.id === 'libreta') { if (p.noEntregada) l.push('  - No entregada'); else p.items.forEach((x) => l.push(`  - ${x.nombre} (${pctTexto(x.peso)}): ${fmt(x.valor)}`)); }
    if (p.id === 'actitud') l.push(`  - Faltas sin justificar en la evaluación: ${num(p.faltasEv.injustificadas)} h`);
    if (p.aclaracion) l.push(`  Aclaración: ${p.aclaracion}`);
  }
  l.push('', `Nota por apartados: ${fmt(b.ap.real)} · boletín ${b.ap.boletinTexto}`);
  return l.join('\n');
}

export function vistaApartadosAlumno(codigoModulo, clave, q) {
  const m = modulo(codigoModulo);
  const a = alumno(clave);
  if (!m || !a) return marco('Evaluación', '<p class="vacio">No encontrado.</p>', { volver: '#/notas', pestana: 'notas' });
  const ev = Number(q.ev || 1);
  const b = N.notaBoletin(m, ev, clave, ctx());

  const cabecera = (x) => `
    <div><span class="sub">Por apartados</span><strong class="grande ${claseBajo(x.ap.real)}">${fmt(x.ap.real)}</strong><span class="sub">Boletín ${x.ap.boletinTexto}${x.ap.real !== null && !x.ap.completa ? ' · provisional' : ''}</span></div>
    <div><span class="sub">Por CE y RA</span><strong class="grande ${claseBajo(x.ce.real)}">${fmt(x.ce.real)}</strong><span class="sub">Boletín ${x.ce.boletinTexto}</span></div>
    <div><span class="sub">Al boletín</span><strong class="grande ${x.boletin !== null && x.boletin < 5 ? 'bajo' : ''}">${x.boletinTexto}</strong><span class="sub">${esc(N.MODELOS[x.modelo])}</span></div>`;

  marco(`${nombre(clave)} · ${etiqueta(m.codigo)} · apartados`, `
    <div class="segmento">${Array.from({ length: m.evaluaciones }, (_, i) => i + 1).map((n) => `<a class="${n === ev ? 'activo' : ''}" href="#/apartados-alumno/${esc(m.codigo)}/${esc(clave)}?ev=${n}">${evTexto(n)}</a>`).join('')}</div>
    <div class="tarjeta notas-cabecera" id="cabecera">${cabecera(b)}</div>
    ${b.ap.perdidaEC ? `<p class="mensaje aviso">Ha superado el límite de faltas (${num(b.ap.faltas.total)} h de ${num(b.ap.faltas.limite)} h): pierde la evaluación continua y el boletín es NE.</p>` : ''}
    ${b.ap.partes.map((p) => `
      <h2>${esc(p.nombre)} · ${pctTexto(p.peso)} <span class="chip ${p.manual !== null ? '' : 'neutro'}" data-chip="${p.id}">${fmt(p.valor)}</span></h2>
      <div class="tarjeta">
        ${detalleParte(p, m, clave, ev)}
        <div class="rejilla-2" style="margin-top:10px">
          <label class="campo"><span>${p.id === 'actitud' ? 'Nota de faltas y actitud (0-10)' : `Nota a mano (vacío = calculada: ${fmt(p.calculada)})`}</span>
            <input type="text" inputmode="decimal" data-nota="${p.id}" value="${esc(p.manual ?? '')}" placeholder="${p.id === 'actitud' ? '' : esc(fmt(p.calculada))}"></label>
        </div>
        <label class="campo" style="margin:0"><span>Aclaración (por si hay reclamación)</span><textarea rows="2" data-aclaracion="${p.id}">${esc(p.aclaracion)}</textarea></label>
      </div>`).join('')}
    <p class="estado-guardado" id="guardado"></p>
    <div class="botones dos">
      <button class="boton secundario" type="button" id="b-copiar">Copiar el detalle (para una reclamación)</button>
      <a class="boton secundario" href="#/nota-alumno/${esc(m.codigo)}/${esc(clave)}?ev=${ev}">Ver el cálculo por CE y RA</a>
      <a class="boton secundario" href="#/evaluacion/${esc(m.codigo)}?ev=${ev}">Toda la ${evTexto(ev)}</a>
    </div>
  `, { volver: `#/evaluacion/${encodeURIComponent(m.codigo)}?ev=${ev}`, pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  let reg = null;
  const comunesTocadas = new Set();
  const guardar = diferido(async () => {
    await D.guardar(reg);
    const ids = [...comunesTocadas]; comunesTocadas.clear();
    for (const id of ids) await copiarComun(m, ev, reg, [clave], id);
    aviso.textContent = `Guardado ${ahoraTexto()}.`;
  }, 600);
  const fila = async (parte) => {
    if (N.COMUNES.includes(parte)) comunesTocadas.add(parte);
    reg = await asegurarRegistro(m, ev);
    const fl = (reg.filas[clave] = reg.filas[clave] || {});
    if (N.COMUNES.includes(parte) && fl[parte]?.nota === undefined) fl[parte] = { ...comunActual(m, ev, clave, ctx(), parte), ...(fl[parte] || {}) };
    fl[parte] = { ...(fl[parte] || {}) };
    return fl[parte];
  };
  const refrescar = () => {
    const x = N.notaBoletin(m, ev, clave, ctx());
    $('#cabecera').innerHTML = cabecera(x);
    for (const p of x.ap.partes) {
      const chip = $(`[data-chip="${p.id}"]`);
      chip.textContent = fmt(p.valor);
      chip.classList.toggle('neutro', p.manual === null);
    }
  };
  $$('[data-nota]').forEach((inp) => inp.addEventListener('input', async () => {
    const v = N.aNumero(inp.value);
    const valido = inp.value === '' || (v !== null && v >= 0 && v <= 10);
    inp.classList.toggle('invalido', !valido);
    if (!valido) return;
    const f = await fila(inp.dataset.nota);
    if (inp.value === '') delete f.nota; else f.nota = v;
    refrescar();
    guardar();
  }));
  $$('[data-aclaracion]').forEach((t) => t.addEventListener('input', async () => {
    const f = await fila(t.dataset.aclaracion);
    if (t.value.trim() === '') delete f.aclaracion; else f.aclaracion = t.value;
    guardar();
  }));
  $('#b-copiar').addEventListener('click', async () => {
    const texto = textoReclamacion(m, clave, ev, N.notaBoletin(m, ev, clave, ctx()));
    try { await navigator.clipboard.writeText(texto); aviso.textContent = 'Detalle copiado.'; } catch { aviso.textContent = 'No se ha podido copiar.'; }
  });
  window.addEventListener('hashchange', () => { if (reg) guardar.ya(); }, { once: true });
}

