import { CIFEAFARM_CE } from './config.js';
// Fase 3: calificar. Prácticas diarias, trabajos, pruebas, observación directa, examen práctico, libreta y notas.
import * as D from './datos.js';
import * as N from './notas.js';
import * as Cierre from './cierre.js';
import * as E from './encargado.js';
import * as IE from './informe-encargado.js';
import * as XN from './excel-notas.js';
import { botonGrupos } from './grupos.js';
import {
  esc, num, hoyISO, fechaCorta, modulo, grupo, modulos, nombresOcultos, fijarModulos, colorModulo, puntoModulo, alumnosDe, alumno, utsDe, listas, ir, diferido, evTexto, etiqueta, nombre, nombreHTML, nombreCortoHTML,
} from './util.js';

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

function nombreCorto(texto) {
  return String(texto).split('.')[0].split(' (')[0];
}

// ---------- Selector de CE (por UT) ----------

function selectorCE({ caja, mods, filtro, elegidos, alCambiar, utInicial = '' }) {
  let ut = utInicial;
  function pintar() {
    const uts = utsDe(mods);
    const opciones = `<option value="">Elige UT…</option><option value="*" ${ut === '*' ? 'selected' : ''}>Todas las UT</option>${uts.map((u) => `<option ${u === ut ? 'selected' : ''}>${esc(u)}</option>`).join('')}`;
    let html = `<select class="sel-ut" aria-label="Unidad de trabajo">${opciones}</select>`;
    for (const codigo of mods) {
      const m = modulo(codigo);
      const lista = m.ce.filter((c) => filtro(c) && ((ut && (ut === '*' || c.ut === ut)) || elegidos.some((x) => x.modulo === codigo && x.codigo === c.codigo)));
      if (!lista.length) continue;
      html += `<div class="ces-modulo">${mods.length > 1 ? `<div class="sub">${esc(etiqueta(codigo))}</div>` : ''}${lista.map((c) => {
        const on = elegidos.some((x) => x.modulo === codigo && x.codigo === c.codigo);
        return `<button type="button" class="ce-chip ${on ? 'activo' : ''}" data-m="${esc(codigo)}" data-c="${esc(c.codigo)}" title="${esc(c.texto)}"><strong>${esc(c.codigo)}</strong> <span>${esc(c.instrumento)} · ${esc(evTexto(c.ev))}</span></button>`;
      }).join('')}</div>`;
    }
    caja.innerHTML = html;
    caja.querySelector('.sel-ut').addEventListener('change', (ev) => { ut = ev.target.value; pintar(); });
    caja.querySelectorAll('.ce-chip').forEach((b) => b.addEventListener('click', () => {
      const i = elegidos.findIndex((x) => x.modulo === b.dataset.m && x.codigo === b.dataset.c);
      if (i >= 0) elegidos.splice(i, 1);
      else elegidos.push({ modulo: b.dataset.m, codigo: b.dataset.c });
      pintar();
      alCambiar();
    }));
  }
  pintar();
}

// ---------- Práctica diaria ----------

export async function abrirPractica(sesion) {
  let p = D.porTipo('practica').find((x) => x.sesion === sesion.id);
  if (!p) {
    const filas = {};
    for (const [clave, marca] of Object.entries(sesion.marcas || {})) if (marca === 'ausente') filas[clave] = { asiste: 'falta' };
    const ces = (sesion.ces || []).filter((x) => modulo(x.modulo)?.ce.find((c) => c.codigo === x.codigo)?.instrumento === 'PP');
    [p] = await D.guardar({ tipo: 'practica', sesion: sesion.id, fecha: sesion.fecha, grupo: sesion.grupo, modulos: [...sesion.modulos], ut: sesion.ut || '', ces, filas });
  }
  ir(`#/practica/${p.id}`);
}

const ASISTE = [
  [undefined, 'Sí', ''],
  ['falta', 'Falta', 'falta'],
  ['justificada', 'Justif.', 'justificada'],
];

export function vistaPractica(id) {
  const p = D.obtener(id);
  if (!p || p.tipo !== 'practica') return marco('Práctica', '<p class="vacio">No encontrada.</p>', { volver: '#/notas', pestana: 'notas' });
  p.filas = p.filas || {};
  p.ces = p.ces || [];
  const items = listas().encargadoItems || [];
  const sesion = p.sesion ? D.obtener(p.sesion) : null;
  const volver = sesion ? `#/sesion/${sesion.id}` : '#/notas';
  let actual = null;
  let medio = false;
  let modoEnc = false; // el teclado pone la nota del encargado en vez de la tuya

  marco(`Práctica · ${fechaCorta(p.fecha)}`, `
    <div class="tarjeta">
      <div class="campo"><span>CE de ejecución práctica (PP) de esta práctica</span><div id="ces" class="ces-elegir"></div></div>
      <p class="ayuda" style="margin:0">${N.modulosDePractica(p, modulos()).length > 1 ? `Práctica común (${esc(N.modulosDePractica(p, modulos()).join(' y '))}): la nota cuenta en la parte de prácticas de todos esos módulos; en el cálculo por CE, en los CE marcados de cada uno. La evaluación la deciden sus CE.` : 'Las notas cuentan en los CE marcados.'}</p>
    </div>
    <div class="tarjeta turno" id="turno"></div>
    <details class="tarjeta plegable" id="d-informe" ${p.informeClaude ? '' : ''}>
      <summary>Informe del encargado: que lo lea Claude${p.informeClaude ? ' · leído' : ''}</summary>
      ${p.informeClaude ? `<div class="mensaje info"><strong>Resumen:</strong> ${esc(p.informeClaude.resumen || '—')}${p.informeClaude.anotaciones ? `<br><strong>Anotaciones:</strong> ${esc(p.informeClaude.anotaciones)}` : ''}${(p.informeClaude.avisos || []).length ? `<br><span class="vencido">${p.informeClaude.avisos.map(esc).join('<br>')}</span>` : ''}</div>` : ''}
      <ol class="ayuda">
        <li>Marca antes quién es el encargado (★).</li>
        <li>Copia la petición y pégala en el chat del proyecto DIACLASHOM con el informe del encargado adjunto (Word, PDF o foto).</li>
        <li>Claude te da en el chat la tabla de notas y su valoración de los 5 ítems, y un bloque JSON: pégalo aquí o carga el archivo y pulsa «Aplicar».</li>
      </ol>
      <p class="ayuda">Se ponen la nota del encargado a cada compañero (la «E»), la valoración de Claude de sus ítems y los CE trabajados. Tus notas no se tocan.</p>
      <button class="boton secundario" type="button" id="b-pet-inf">Copiar petición para Claude</button>
      <textarea id="t-inf" rows="4" placeholder="Pega aquí el JSON que te devuelva Claude"></textarea>
      <div class="botones dos"><label class="boton secundario archivo">Cargar archivo<input type="file" id="i-inf" hidden></label><button class="boton" type="button" id="b-apl-inf">Aplicar</button></div>
      <div id="a-inf" class="ayuda"></div>
    </details>
    <div class="botones" style="margin-bottom:12px">${botonGrupos({ practica: p })}<a class="boton secundario" href="#/encargados/${esc(p.modulos[0])}?ev=${esc(String((() => { const m0 = modulo(p.modulos[0]); const c = (p.ces || []).find((x) => x.modulo === p.modulos[0]); return m0?.ce.find((y) => y.codigo === c?.codigo)?.ev || 1; })()))}">Tabla de prácticas del encargado</a></div>
    <p class="ayuda">Toca un alumno y después su nota. La estrella marca al encargado: ese día se valora con sus 5 ítems (los tuyos y los de Claude al leer su informe; cuenta la media) y cuenta doble. «Falta» y «No prep.» cuentan 0; «Justif.» cuenta 5.
      Con «Nota del encargado» el teclado pone la que da el encargado a cada compañero (sale debajo, con «E»): si hay las dos, cuenta la media.</p>
    <div class="tarjeta"><ul class="lista practica" id="filas"></ul></div>
    <div class="teclado" id="teclado" aria-label="Teclado de notas">
      <div class="teclado-cab"><span id="t-actual">Elige un alumno</span><span class="estado-guardado" id="guardado"></span></div>
      <div class="segmento modo-teclado" style="margin:0 0 6px"><button type="button" data-modo="prof" class="activo">Tu nota</button><button type="button" data-modo="enc">Nota del encargado</button></div>
      <div class="teclas">
        ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join('')}
        <button type="button" data-medio class="${medio ? 'activo' : ''}">,5</button>
        <button type="button" data-borrar>Borrar</button>
      </div>
    </div>
    <div class="botones" style="margin-top:16px"><button class="boton peligro" type="button" id="b-borrar">Borrar las notas de esta práctica</button></div>
  `, { volver, pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  const guardar = diferido(async () => {
    aviso.textContent = 'Guardando…';
    await D.guardar(p);
    aviso.textContent = `Guardado ${ahoraTexto()}`;
  }, 500);

  selectorCE({
    caja: $('#ces'), mods: N.modulosDePractica(p, modulos()), filtro: (c) => c.instrumento === 'PP', elegidos: p.ces, utInicial: p.ut, alCambiar: guardar,
  });

  const alumnos = alumnosDe(p.grupo);
  const fila = (clave) => (p.filas[clave] = p.filas[clave] || {});

  // ---------- Informe del encargado leído por Claude ----------
  const datosInforme = () => ({ p, alumnos: alumnos.map((a) => a.clave), modulos: N.modulosDePractica(p, modulos()).map(modulo).filter(Boolean) });
  $('#b-pet-inf').addEventListener('click', async () => {
    const enc = alumnos.find((a) => p.filas[a.clave]?.rol === 'encargado');
    if (!enc) { $('#a-inf').innerHTML = '<span class="vencido">Marca primero al encargado (★).</span>'; return; }
    const est = E.ESTADOS_INFORME.find(([k]) => k === p.filas[enc.clave].informe)?.[1] || '';
    const t = IE.textoPeticion({ ...datosInforme(), encargado: enc.clave, items, estadoInforme: est.toLowerCase(), nombre: (c) => nombre(c) });
    try { await navigator.clipboard.writeText(t); $('#a-inf').textContent = 'Copiado. Pégalo en el chat del proyecto y adjunta el informe.'; } catch {
      $('#a-inf').innerHTML = `Copia este texto:<textarea class="peticion" readonly rows="8">${esc(t)}</textarea>`;
    }
  });
  $('#i-inf').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) $('#t-inf').value = await f.text(); });
  $('#b-apl-inf').addEventListener('click', async () => {
    let r;
    try { r = IE.leerInforme($('#t-inf').value, datosInforme()); } catch (err) { $('#a-inf').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; return; }
    const encActual = alumnos.find((a) => p.filas[a.clave]?.rol === 'encargado')?.clave;
    if (r.encargado && encActual && r.encargado !== encActual && !confirm(`El informe dice que el encargado fue ${nombre(r.encargado)}, y aquí está marcado ${nombre(encActual)}. ¿Cambiar al del informe?`)) return;
    const pisa = Object.entries(r.notas).filter(([k]) => p.filas[k]?.valorEnc !== undefined && p.filas[k]?.valorEnc !== null && p.filas[k].valorEnc !== r.notas[k]).length;
    if (pisa && !confirm(`${pisa} alumno${pisa > 1 ? 's ya tienen' : ' ya tiene'} otra nota del encargado. ¿Cambiarla por la del informe?`)) return;
    guardar.cancelar?.();
    IE.aplicarInforme(p, r);
    await D.guardar(p);
    vistaPractica(p.id);
    setTimeout(() => {
      const caja = $('#a-inf');
      if (caja) { $('#d-informe').open = true; caja.innerHTML = `<strong>Aplicado.</strong> ${Object.keys(r.notas).length} notas a compañeros${r.items ? ', los 5 ítems de Claude' : ''}${r.ces.length ? ` y ${r.ces.length} CE (${r.ces.map((x) => esc(`${x.modulo} ${x.codigo}`)).join(', ')})` : ''}.`; }
    }, 30);
  });

  function textoNota(f) {
    if (f.asiste === 'falta' || f.noPreparado) return '0';
    if (f.asiste === 'justificada') return '5';
    if (f.rol === 'encargado') { const n = N.notaEncargadoDia(f); return n === null ? 'Enc.' : fmt(n, 1); }
    return f.valor === undefined || f.valor === null || f.valor === '' ? '' : fmt(Number(f.valor), 2);
  }
  const hayEnc = (f) => f.valorEnc !== undefined && f.valorEnc !== null && f.valorEnc !== '' && !f.asiste && !f.noPreparado && f.rol !== 'encargado';
  const cajaHTML = (f) => `${esc(textoNota(f))}${hayEnc(f) ? `<small class="nota-enc">E ${esc(fmt(Number(f.valorEnc), 2))}</small>` : ''}`;
  function textoActual(f) {
    const t = textoNota(f) || 'sin nota';
    return hayEnc(f) ? `${t} · encargado ${fmt(Number(f.valorEnc), 2)} → cuenta ${fmt(N.valorPractica(f)?.valor, 2)}` : t;
  }

  function pintarFilas() {
    $('#filas').innerHTML = alumnos.map((a) => {
      const f = p.filas[a.clave] || {};
      const asiste = f.noPreparado ? [null, 'No prep.', 'falta'] : (ASISTE.find((x) => x[0] === f.asiste) || ASISTE[0]);
      const enc = f.rol === 'encargado';
      return `<li class="fila-alumno ${actual === a.clave ? 'seleccionada' : ''} ${f.asiste || f.noPreparado ? 'ausente' : ''}" data-clave="${esc(a.clave)}">
        <div class="item">
          <button type="button" class="crece clave sel" data-sel="${esc(a.clave)}" title="${esc(nombre(a.clave))}">${nombreCortoHTML(a.clave)}</button>
          <button type="button" class="asiste ${asiste[2]}" data-asiste="${esc(a.clave)}">${asiste[1]}</button>
          <button type="button" class="caja-nota ${actual === a.clave ? 'activa' : ''}" data-sel="${esc(a.clave)}" aria-label="Nota">${cajaHTML(f)}</button>
          <button type="button" class="estrella ${enc ? 'activo' : ''}" data-enc="${esc(a.clave)}" aria-pressed="${enc}" title="Encargado">${enc ? '★' : '☆'}</button>
          <button type="button" class="coment ${f.comentario ? 'activo' : ''}" data-com="${esc(a.clave)}" title="Comentario">💬</button>
        </div>
        ${enc ? itemsEncargadoHTML(a.clave, f) : ''}
        ${enc ? informeHTML(f) : ''}
        ${f.verComentario || f.comentario ? `<input type="text" class="comentario" data-comentario="${esc(a.clave)}" placeholder="Comentario" value="${esc(f.comentario || '')}">` : ''}
      </li>`;
    }).join('');
    $('#t-actual').textContent = actual ? `${modoEnc ? 'Encargado → ' : ''}${nombre(actual)}: ${textoActual(p.filas[actual] || {})}` : (modoEnc ? 'Nota del encargado: elige un alumno' : 'Elige un alumno');
    pintarTurno();
    enlazar();
  }

  function itemsEncargadoHTML(clave, f) {
    const nC = N.notaEncargado(f.itemsClaude);
    const nL = N.notaEncargado(f.items);
    const nD = N.notaEncargadoDia(f);
    return `<div class="tabla-notas items-enc"><table>
      <thead><tr><th>Ítem (20 % cada uno)</th><th>Claude</th><th>Tú</th></tr></thead>
      <tbody>${items.map((it, i) => `<tr><th scope="row">${esc(it)}${f.motivosClaude?.[i] ? `<small class="sub">${esc(f.motivosClaude[i])}</small>` : ''}</th>
        <td class="calc">${f.itemsClaude?.[i] ?? '—'}</td>
        <td><input type="text" inputmode="decimal" class="nota" data-item="${i}" data-clave="${esc(clave)}" value="${esc(f.items?.[i] ?? '')}" aria-label="${esc(it)}"></td></tr>`).join('')}</tbody>
      <tfoot><tr><th>Media</th><td>${nC === null ? '—' : fmt(nC, 2)}</td><td>${nL === null ? '—' : fmt(nL, 2)}</td></tr>
        <tr><th colspan="2">Nota del encargado este día (media de las dos, cuenta doble)</th><td><strong data-nota-dia>${nD === null ? '—' : fmt(nD, 2)}</strong></td></tr></tfoot>
    </table></div>
    <label class="campo"><span>Anotaciones</span><textarea rows="2" data-anot="${esc(clave)}" placeholder="Lo que quieras recordar de su día de encargado">${esc(f.anotaciones || '')}</textarea></label>`;
  }

  // ---------- Turno de encargado e informe ----------
  function hacerEncargado(f) {
    f.rol = 'encargado';
    f.items = f.items || [null, null, null, null, null];
    delete f.asiste; delete f.noPreparado; delete f.pierdeTurno; delete f.valor;
  }
  const ordenTurno = () => (E.ORDEN_DESCENDENTE[p.grupo] ? [...alumnos].reverse() : alumnos).map((a) => a.clave);
  const plazo = () => E.plazoInforme(p.fecha, sesion?.fin);

  function informeHTML(f) {
    const vencido = !f.informe && new Date() > plazo();
    return `<div class="informe">
      <span class="sub">Informe · plazo hasta ${esc(plazo().toLocaleString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}${vencido ? ' · <strong class="vencido">fuera de plazo</strong>' : ''}</span>
      <div class="opciones-informe">${E.ESTADOS_INFORME.map(([k, t]) => `<button type="button" class="chip-filtro ${f.informe === k ? 'activo' : ''}" data-informe="${k || ''}">${t}</button>`).join('')}</div>
    </div>`;
  }

  function pintarTurno() {
    const caja = $('#turno');
    const enc = alumnos.find((a) => p.filas[a.clave]?.rol === 'encargado');
    const perdidos = alumnos.filter((a) => p.filas[a.clave]?.noPreparado || p.filas[a.clave]?.pierdeTurno);
    const listaPerdidos = perdidos.length ? `<div class="perdidos">${perdidos.map((a) => `<span>${nombreCortoHTML(a.clave)} · ${p.filas[a.clave].noPreparado ? 'no vino preparado' : 'falta sin justificar'} <button type="button" class="enlace" data-deshacer="${esc(a.clave)}">Deshacer</button></span>`).join('')}</div>` : '';
    if (enc) {
      caja.innerHTML = `<div class="titulo">★ Encargado: ${nombreHTML(enc.clave)}</div>${listaPerdidos}`;
    } else {
      const t = E.turnoSiguiente(ordenTurno(), E.anterioresA(p, D.porTipo('practica')), p.filas);
      caja.innerHTML = t ? `
        <div class="sub">Turno de encargado · ${p.grupo === 'G2' ? 'del último al primero' : 'del primero al último'} · vuelta ${t.vuelta}</div>
        <div class="titulo">Le toca: ${nombreHTML(t.clave)}</div>
        ${listaPerdidos}
        <div class="botones-turno">
          <button type="button" class="boton pequeno" data-turno="enc" data-clave="${esc(t.clave)}">Es el encargado</button>
          <button type="button" class="boton pequeno secundario" data-turno="nopre" data-clave="${esc(t.clave)}">No viene preparado</button>
          <button type="button" class="boton pequeno secundario" data-turno="falta" data-clave="${esc(t.clave)}">Falta</button>
          <button type="button" class="boton pequeno secundario" data-turno="just" data-clave="${esc(t.clave)}">Falta justificada</button>
        </div>
        <p class="ayuda" style="margin:0">«No viene preparado» y «Falta»: un 0 y pierde el turno hasta la siguiente vuelta. «Falta justificada»: conserva el turno para la próxima práctica. Para elegir a otro, toca su ☆.</p>`
        : `<div class="titulo">Turno de encargado</div>${listaPerdidos}<p class="sub">Nadie disponible hoy.</p>`;
    }
    caja.querySelectorAll('[data-turno]').forEach((b) => b.addEventListener('click', () => {
      const f = fila(b.dataset.clave);
      delete f.valor; delete f.rol;
      if (b.dataset.turno === 'enc') { hacerEncargado(f); actual = b.dataset.clave; }
      if (b.dataset.turno === 'nopre') { f.noPreparado = true; delete f.asiste; }
      if (b.dataset.turno === 'falta') { f.asiste = 'falta'; f.pierdeTurno = true; }
      if (b.dataset.turno === 'just') { f.asiste = 'justificada'; delete f.pierdeTurno; }
      pintarFilas();
      guardar();
    }));
    caja.querySelectorAll('[data-deshacer]').forEach((b) => b.addEventListener('click', () => {
      const f = fila(b.dataset.deshacer);
      delete f.noPreparado; delete f.pierdeTurno;
      if (f.asiste === 'falta') delete f.asiste;
      pintarFilas();
      guardar();
    }));
  }

  function siguiente(desde) {
    const i = alumnos.findIndex((a) => a.clave === desde);
    for (let k = i + 1; k < alumnos.length; k++) {
      const f = p.filas[alumnos[k].clave] || {};
      if (!f.asiste && !f.noPreparado && f.rol !== 'encargado') return alumnos[k].clave;
    }
    return null;
  }

  function enlazar() {
    $$('[data-sel]').forEach((b) => b.addEventListener('click', () => { actual = b.dataset.sel; pintarFilas(); }));
    $$('[data-asiste]').forEach((b) => b.addEventListener('click', () => {
      const f = fila(b.dataset.asiste);
      delete f.pierdeTurno;
      if (f.noPreparado) { delete f.noPreparado; pintarFilas(); guardar(); return; }
      const i = ASISTE.findIndex((x) => x[0] === f.asiste);
      const sig = ASISTE[(i + 1) % ASISTE.length][0];
      if (sig) f.asiste = sig; else delete f.asiste;
      pintarFilas();
      guardar();
    }));
    $$('[data-enc]').forEach((b) => b.addEventListener('click', () => {
      const f = fila(b.dataset.enc);
      if (f.rol === 'encargado') { delete f.rol; } else { hacerEncargado(f); }
      actual = b.dataset.enc;
      pintarFilas();
      guardar();
    }));
    $$('[data-com]').forEach((b) => b.addEventListener('click', () => {
      const f = fila(b.dataset.com);
      f.verComentario = true;
      pintarFilas();
      raiz().querySelector(`[data-comentario="${CSS.escape(b.dataset.com)}"]`)?.focus();
    }));
    $$('[data-informe]').forEach((b) => b.addEventListener('click', () => {
      const clave = b.closest('li').dataset.clave;
      const f = fila(clave);
      if (b.dataset.informe) f.informe = b.dataset.informe; else delete f.informe;
      pintarFilas();
      guardar();
    }));
    $$('[data-comentario]').forEach((inp) => inp.addEventListener('input', () => { fila(inp.dataset.comentario).comentario = inp.value; guardar(); }));
    $$('[data-item]').forEach((inp) => inp.addEventListener('input', () => {
      const f = fila(inp.dataset.clave);
      const v = N.aNumero(inp.value);
      f.items[Number(inp.dataset.item)] = v !== null && v >= 0 && v <= 10 ? v : null;
      inp.classList.toggle('invalido', inp.value !== '' && f.items[Number(inp.dataset.item)] === null);
      const li = raiz().querySelector(`li[data-clave="${CSS.escape(inp.dataset.clave)}"]`);
      const caja = li?.querySelector('.caja-nota');
      if (caja) caja.textContent = textoNota(f);
      const nd = li?.querySelector('[data-nota-dia]');
      if (nd) { const n = N.notaEncargadoDia(f); nd.textContent = n === null ? '—' : fmt(n, 2); }
      guardar();
    }));
    $$('[data-anot]').forEach((t) => t.addEventListener('input', () => { fila(t.dataset.anot).anotaciones = t.value; guardar(); }));
  }

  $$('#teclado [data-n]').forEach((b) => b.addEventListener('click', () => {
    if (!actual) return;
    const f = fila(actual);
    if (f.rol === 'encargado' || f.noPreparado) return; // el encargado se valora con sus ítems; el no preparado es un 0
    let v = Number(b.dataset.n);
    if (medio && v < 10) v += 0.5;
    if (modoEnc) f.valorEnc = v; else f.valor = v;
    delete f.asiste;
    actual = siguiente(actual) || actual;
    pintarFilas();
    guardar();
  }));
  $$('#teclado [data-modo]').forEach((b) => b.addEventListener('click', () => {
    modoEnc = b.dataset.modo === 'enc';
    $$('#teclado [data-modo]').forEach((x) => x.classList.toggle('activo', x === b));
    $('#teclado').classList.toggle('modo-enc', modoEnc);
    pintarFilas();
  }));
  $('#teclado [data-medio]').addEventListener('click', (ev) => { medio = !medio; ev.currentTarget.classList.toggle('activo', medio); });
  $('#teclado [data-borrar]').addEventListener('click', () => {
    if (!actual) return;
    delete fila(actual)[modoEnc ? 'valorEnc' : 'valor'];
    pintarFilas();
    guardar();
  });
  $('#b-borrar').addEventListener('click', async () => {
    if (!confirm('¿Borrar todas las notas de esta práctica?')) return;
    guardar.cancelar();
    await D.borrar(p.id);
    ir(volver);
  });
  window.addEventListener('hashchange', () => { if (D.obtener(p.id)) guardar.ya(); }, { once: true });
  pintarFilas();
}

// ---------- Trabajos, pruebas, observación directa y examen práctico ----------

const INSTR_CALIFICACION = ['TP', 'PE', 'OD', 'EXP'];
const instrCE = (i) => (i === 'EXP' ? 'PP' : i);

export async function nuevaCalificacion(q) {
  const sesion = q.sesion ? D.obtener(q.sesion) : null;
  const mod = q.modulo || sesion?.modulos?.[0] || modulos()[0].codigo;
  const instrumento = INSTR_CALIFICACION.includes(q.instrumento) ? q.instrumento : 'TP';
  const ces = (sesion?.ces || []).filter((x) => x.modulo === mod && modulo(mod).ce.find((c) => c.codigo === x.codigo)?.instrumento === instrCE(instrumento)).map((x) => x.codigo);
  const [c] = await D.guardar({
    tipo: 'calificacion', titulo: sesion?.clase === 'salida' && sesion.lugar ? `Salida: ${sesion.lugar}` : '', fecha: sesion?.fecha || hoyISO(),
    sesion: sesion?.id || '', modulo: mod, instrumento, ut: sesion?.ut || '', ces, filas: {},
  });
  ir(`#/calificacion/${c.id}`);
}

export function vistaCalificacion(id) {
  const c = D.obtener(id);
  if (!c || c.tipo !== 'calificacion') return marco('Calificación', '<p class="vacio">No encontrada.</p>', { volver: '#/notas', pestana: 'notas' });
  c.filas = c.filas || {};
  c.ces = c.ces || [];
  const volver = c.sesion && D.obtener(c.sesion) ? `#/sesion/${c.sesion}` : '#/notas';

  marco(c.titulo || N.INSTRUMENTOS[c.instrumento], `
    <form id="f-cal" class="formulario" autocomplete="off">
      <label class="campo"><span>Título</span><input type="text" name="titulo" value="${esc(c.titulo)}" placeholder="Ej.: Informe de vacunación, Examen práctico final…"></label>
      <div class="rejilla-2">
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${esc(c.fecha)}"></label>
        <label class="campo"><span>Módulo</span><select name="modulo">${modulos().map((m) => `<option value="${esc(m.codigo)}" ${m.codigo === c.modulo ? 'selected' : ''}>${esc(etiqueta(m.codigo))} · ${esc(grupo(m.grupo)?.nombre || '')}</option>`).join('')}</select></label>
      </div>
      ${c.instrumento === 'USO' ? `<p class="mensaje info">Propuesta calculada con el uso de CIFEAFARM${c.desde ? ` del ${esc(c.desde.split('-').reverse().join('/'))} al ${esc((c.hasta || '').split('-').reverse().join('/'))}` : ''}${c.objetivo ? ` (objetivo por semana: ${esc(c.objetivo.dias)} días y ${esc(c.objetivo.registros)} registros)` : c.diasRef ? ` (días de referencia: ${esc(c.diasRef)})` : ''}. ${c.ev ? `Es la nota del apartado CIFEAFARM de la ${evTexto(c.ev)}` : 'Cuenta como una nota más del CE.'} Cambia a mano lo que quieras: tus notas se conservan al actualizarla. Si borras una, al actualizar vuelve la calculada. El comentario de cada alumno resume sus datos.</p>` : c.examen ? `<p class="mensaje info">Examen teórico (prueba escrita). Las notas salen de la corrección de las tablillas: <a href="#/correccion/${esc(c.examen)}">abrir la corrección</a>. Aquí puedes retocar una nota a mano.</p>` : `<fieldset class="campo"><legend>Instrumento</legend>
        <div class="opciones">${INSTR_CALIFICACION.filter((i) => i !== 'PE' || c.instrumento === 'PE').map((i) => `<label class="opcion"><input type="radio" name="instrumento" value="${i}" ${c.instrumento === i ? 'checked' : ''}><span>${esc(N.INSTRUMENTOS[i])}</span></label>`).join('')}</div>
      </fieldset>`}
      ${c.instrumento === 'EXP' ? '<p class="mensaje info">El examen práctico final sustituye a la nota de prácticas de los CE PP marcados, solo para los alumnos que tengan nota aquí.</p>' : ''}
      <div class="campo"><span>CE que se califican</span><div id="ces" class="ces-elegir"></div></div>
      <p class="estado-guardado" id="guardado">Se guarda solo.</p>
    </form>
    ${!c.examen && c.instrumento !== 'USO' ? `<details class="tarjeta plegable" ${c.ces.length ? '' : 'open'}>
      <summary>Que Claude elija los CE (aunque abarque varias UT)</summary>
      <ol class="ayuda">
        <li>Describe el trabajo, la prueba o lo que vas a observar (o pega el enunciado). No pongas nombres de alumnos.</li>
        <li>Copia la petición y pégala en el chat del proyecto DIACLASHOM; si tienes el enunciado en un archivo, adjúntalo.</li>
        <li>Pega aquí lo que te devuelva Claude y pulsa «Aplicar CE». Luego puedes quitar o añadir CE a mano.</li>
      </ol>
      <textarea id="t-desc" rows="4" placeholder="Qué tienen que hacer, qué se entrega, qué se valora…">${esc(c.descripcion || '')}</textarea>
      <button class="boton secundario" type="button" id="b-pedir-ce">Copiar petición para Claude</button>
      <textarea id="t-ces" rows="3" placeholder="Pega aquí la respuesta de Claude"></textarea>
      <button class="boton" type="button" id="b-aplicar-ce">Aplicar CE</button>
      <div id="a-ces" class="ayuda"></div>
    </details>` : ''}
    <div id="rejilla"></div>
    <div class="botones" style="margin-top:20px"><button class="boton peligro" type="button" id="b-borrar">Borrar esta calificación</button></div>
  `, { volver, pestana: 'notas', editable: true });

  const f = $('#f-cal');
  const aviso = $('#guardado');
  const guardar = diferido(async () => {
    aviso.textContent = 'Guardando…';
    await D.guardar(c);
    aviso.textContent = `Guardado ${ahoraTexto()}`;
  }, 600);

  const elegidos = c.ces.map((codigo) => ({ modulo: c.modulo, codigo }));
  function pintarSelector() {
    selectorCE({
      caja: $('#ces'), mods: [c.modulo], filtro: (x) => c.instrumento === 'USO' || x.instrumento === instrCE(c.instrumento), elegidos, utInicial: c.ut,
      alCambiar: () => { c.ces = elegidos.map((x) => x.codigo); if (c.notaUnica) repartirNotaExamen(); pintarRejilla(); guardar(); },
    });
  }

  // Examen con una sola nota: la nota del examen (todas sus preguntas, también las de CE de otras evaluaciones)
  // se pone igual en cada CE marcado, que son los de prueba escrita de la evaluación del examen.
  function repartirNotaExamen() {
    for (const fl of Object.values(c.filas)) {
      if (fl.examen === undefined || fl.examen === null) continue;
      fl.notas = {};
      for (const x of c.ces) fl.notas[x] = fl.examen;
    }
  }

  function pintarRejillaExamen(m, alumnos) {
    $('#rejilla').innerHTML = `
      <p class="mensaje info">Nota del examen (todas sus preguntas, también las de CE de otras evaluaciones). Se pone igual en cada CE marcado: ${c.ces.map(esc).join(', ')}.</p>
      <div class="tabla-notas"><table>
        <thead><tr><th>Alumno</th><th>Nota del examen</th><th>Comentario</th></tr></thead>
        <tbody>${alumnos.map((a) => {
          const fl = c.filas[a.clave] || {};
          return `<tr><th scope="row">${nombreHTML(a.clave)}</th><td><input type="text" inputmode="decimal" class="nota" data-clave="${esc(a.clave)}" data-ce="examen" value="${esc(fl.examen ?? '')}" aria-label="${esc(a.clave)} nota del examen"></td>
            <td><input type="text" class="com" data-clave="${esc(a.clave)}" value="${esc(fl.comentario || '')}" aria-label="Comentario ${esc(a.clave)}"></td></tr>`;
        }).join('')}</tbody>
      </table></div>`;
    $$('#rejilla input.nota').forEach((inp) => inp.addEventListener('input', () => {
      const fl = (c.filas[inp.dataset.clave] = c.filas[inp.dataset.clave] || { notas: {} });
      const v = N.aNumero(inp.value);
      const valido = inp.value === '' || (v !== null && v >= 0 && v <= 10);
      inp.classList.toggle('invalido', !valido);
      if (inp.value === '') { delete fl.examen; fl.notas = {}; } else if (valido) { fl.examen = v; fl.notas = Object.fromEntries(c.ces.map((x) => [x, v])); }
      guardar();
    }));
    $$('#rejilla input.com').forEach((inp) => inp.addEventListener('input', () => {
      const fl = (c.filas[inp.dataset.clave] = c.filas[inp.dataset.clave] || { notas: {} });
      fl.comentario = inp.value;
      guardar();
    }));
    $$('#rejilla input.nota').forEach((inp, k, todos) => inp.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      todos[k + 1]?.focus();
    }));
  }

  function pintarRejilla() {
    const m = modulo(c.modulo);
    const alumnos = alumnosDe(m.grupo);
    if (!c.ces.length) { $('#rejilla').innerHTML = '<p class="vacio">Marca al menos un CE para poner notas.</p>'; return; }
    if (c.notaUnica) { pintarRejillaExamen(m, alumnos); return; }
    $('#rejilla').innerHTML = `
      <div class="tabla-notas"><table>
        <thead><tr><th>Alumno</th>${c.ces.map((x) => `<th title="${esc(m.ce.find((y) => y.codigo === x)?.texto || '')}">${esc(x)}</th>`).join('')}<th>Comentario</th></tr></thead>
        <tbody>${alumnos.map((a) => {
          const fl = c.filas[a.clave] || {};
          return `<tr><th scope="row">${nombreHTML(a.clave)}</th>${c.ces.map((x) => `<td><input type="text" inputmode="decimal" class="nota" data-clave="${esc(a.clave)}" data-ce="${esc(x)}" value="${esc(fl.notas?.[x] ?? '')}" aria-label="${esc(a.clave)} ${esc(x)}"></td>`).join('')}
            <td><input type="text" class="com" data-clave="${esc(a.clave)}" value="${esc(fl.comentario || '')}" aria-label="Comentario ${esc(a.clave)}"></td></tr>`;
        }).join('')}</tbody>
      </table></div>`;
    $$('#rejilla input.nota').forEach((inp) => inp.addEventListener('input', () => {
      const fl = (c.filas[inp.dataset.clave] = c.filas[inp.dataset.clave] || { notas: {} });
      fl.notas = fl.notas || {};
      const v = N.aNumero(inp.value);
      const valido = inp.value === '' || (v !== null && v >= 0 && v <= 10);
      inp.classList.toggle('invalido', !valido);
      if (inp.value === '') delete fl.notas[inp.dataset.ce];
      else if (valido) fl.notas[inp.dataset.ce] = v;
      guardar();
    }));
    $$('#rejilla input.com').forEach((inp) => inp.addEventListener('input', () => {
      const fl = (c.filas[inp.dataset.clave] = c.filas[inp.dataset.clave] || { notas: {} });
      fl.comentario = inp.value;
      guardar();
    }));
    // Intro baja a la fila siguiente, como en una hoja de cálculo.
    $$('#rejilla input.nota').forEach((inp) => inp.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const todos = $$(`#rejilla input.nota[data-ce="${CSS.escape(inp.dataset.ce)}"]`);
      todos[todos.indexOf(inp) + 1]?.focus();
    }));
  }

  f.addEventListener('input', (ev) => { if (ev.target.name === 'titulo') { c.titulo = ev.target.value; guardar(); } });
  f.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.name === 'fecha') c.fecha = t.value;
    if (t.name === 'modulo' || t.name === 'instrumento') {
      if (c.ces.length && Object.keys(c.filas).length && !confirm('Al cambiar el módulo o el instrumento se quitan los CE marcados. ¿Seguir?')) { vistaCalificacion(id); return; }
      c[t.name] = t.value;
      c.ces = [];
      elegidos.length = 0;
      guardar.ya();
      vistaCalificacion(id);
      return;
    }
    guardar();
  });
  $('#b-borrar').addEventListener('click', async () => {
    if (!confirm('¿Borrar esta calificación y todas sus notas?')) return;
    guardar.cancelar();
    await D.borrar(c.id);
    ir(volver);
  });
  window.addEventListener('hashchange', () => { if (D.obtener(c.id)) guardar.ya(); }, { once: true });
  if ($('#b-pedir-ce')) {
    $('#t-desc').addEventListener('input', (ev) => { c.descripcion = ev.target.value; guardar(); });
    $('#b-pedir-ce').addEventListener('click', async () => {
      const t = peticionCE(c);
      try { await navigator.clipboard.writeText(t); $('#a-ces').textContent = 'Copiado. Pégalo en el chat del proyecto DIACLASHOM.'; } catch {
        $('#a-ces').innerHTML = `Copia este texto:<textarea class="peticion" readonly rows="8">${esc(t)}</textarea>`;
      }
    });
    $('#b-aplicar-ce').addEventListener('click', () => {
      let r;
      try { r = leerCE($('#t-ces').value, c); } catch (err) { $('#a-ces').innerHTML = `<span class="vencido">${esc(err.message)}</span>`; return; }
      if (Object.values(c.filas).some((fl) => Object.keys(fl.notas || {}).some((x) => !r.ces.includes(x))) && !confirm('Hay notas puestas en CE que Claude no ha elegido; esas notas dejarán de contar. ¿Seguir?')) return;
      elegidos.length = 0;
      r.ces.forEach((codigo) => elegidos.push({ modulo: c.modulo, codigo }));
      c.ces = [...r.ces];
      pintarSelector();
      pintarRejilla();
      guardar.ya();
      $('#a-ces').innerHTML = `Aplicados: <strong>${r.ces.map(esc).join(', ')}</strong>.${r.fuera.length ? ` Descartados (no son CE de ${esc(N.INSTRUMENTOS[c.instrumento])} de este módulo): ${r.fuera.map(esc).join(', ')}.` : ''}${r.motivos.length ? `<ul>${r.motivos.map(([k, v]) => `<li><strong>${esc(k)}</strong>: ${esc(v)}</li>`).join('')}</ul>` : ''}`;
    });
  }
  pintarSelector();
  pintarRejilla();
}

// CE que cuentan con este instrumento (el examen práctico final califica CE de práctica, PP).
function cesPosibles(c) {
  const m = modulo(c.modulo);
  return m.ce.filter((x) => x.instrumento === instrCE(c.instrumento));
}

export function peticionCE(c) {
  const m = modulo(c.modulo);
  return [
    `DIACLASHOM · CE de una calificación (${c.id})`,
    `Módulo: ${etiqueta(m.codigo)} ${m.nombre} · Instrumento: ${N.INSTRUMENTOS[c.instrumento]} · Fecha: ${c.fecha || 'sin fecha'}${c.titulo ? ` · Título: ${c.titulo}` : ''}`,
    '',
    'Descripción (de Luis):',
    c.descripcion?.trim() || '(sin descripción: mira el enunciado que te adjunto)',
    '',
    `CE del módulo que se califican con este instrumento (código, RA, UT, evaluación: texto). Solo estos cuentan en la nota:`,
    ...cesPosibles(c).map((x) => `- ${x.codigo} (${x.ra}, ${x.ut}, ${x.ev}.ª ev.): ${x.texto}`),
    '',
    'Valora qué CE evalúa de verdad este trabajo, sean de una o de varias UT. Elige los de la evaluación en la que se hace (por la fecha), salvo que el trabajo evalúe claramente uno de otra.',
    'No elijas un CE solo porque el tema se parezca: tiene que poder calificarse con lo que el alumno hace o entrega. Si con la descripción no está claro, pregúntame antes de elegir.',
    'En el chat explícame en una línea por qué cada CE. Y devuélveme este bloque JSON para pegarlo en la app:',
    `{"diaclashom":"ces","calificacion":"${c.id}","ces":["1.b","2.f"],"motivos":{"1.b":"por qué"}}`,
  ].join('\n');
}

export function leerCE(texto, c) {
  const t = String(texto || '');
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  if (i < 0 || j < i) throw new Error('No encuentro el bloque JSON con los CE.');
  let d;
  try { d = JSON.parse(t.slice(i, j + 1)); } catch { throw new Error('El JSON de los CE no es válido.'); }
  if (!Array.isArray(d.ces)) throw new Error('El JSON no trae la lista «ces».');
  const validos = new Set(cesPosibles(c).map((x) => x.codigo));
  const pedidos = [...new Set(d.ces.map((x) => String(x).trim()))];
  const ces = pedidos.filter((x) => validos.has(x));
  if (!ces.length) throw new Error(`Ninguno de los CE devueltos (${pedidos.join(', ') || 'ninguno'}) es de ${N.INSTRUMENTOS[c.instrumento]} en este módulo.`);
  const motivos = Object.entries(d.motivos || {}).filter(([k]) => ces.includes(k)).map(([k, v]) => [k, String(v)]);
  return { ces, fuera: pedidos.filter((x) => !validos.has(x)), motivos };
}

// ---------- Libreta ----------

export async function abrirLibreta(codigoGrupo, ev) {
  let l = D.porTipo('libreta').find((x) => x.grupo === codigoGrupo && Number(x.ev) === Number(ev));
  if (!l) [l] = await D.guardar({ tipo: 'libreta', grupo: codigoGrupo, ev: Number(ev), fecha: hoyISO(), filas: {} });
  ir(`#/libreta/${l.id}`);
}

export function vistaLibreta(id) {
  const l = D.obtener(id);
  if (!l || l.tipo !== 'libreta') return marco('Libreta', '<p class="vacio">No encontrada.</p>', { volver: '#/notas', pestana: 'notas' });
  l.filas = l.filas || {};
  const apartados = listas().libretaApartados;
  const g = grupo(l.grupo);
  const mods = modulos().filter((m) => m.grupo === l.grupo);
  const imprescindible = mods.some((m) => m.libretaImprescindible);
  const ENTREGA = [[undefined, '—'], [true, 'Sí'], [false, 'No']];

  marco(`Libreta · ${g?.nombre || ''} · ${evTexto(l.ev)}`, `
    <div class="tarjeta">
      <label class="campo" style="margin:0"><span>Fecha de recogida</span><input type="date" id="l-fecha" value="${esc(l.fecha)}"></label>
      <p class="ayuda" style="margin:10px 0 0">Cuenta como un trabajo más en cada CE TP de la ${evTexto(l.ev)} de ${mods.map((m) => esc(etiqueta(m.codigo))).join(' y ')}.
      ${imprescindible ? ' Es imprescindible para evaluar las prácticas: si no la entrega, los CE de prácticas (PP) de esta evaluación quedan sin evaluar (NE) hasta que la entregue, y cuenta un 0 como trabajo.' : ''}
      Apartados: ${apartados.map((a) => `${esc(nombreCorto(a.nombre))} ${Math.round(a.peso * 100)} %`).join(' · ')}.</p>
    </div>
    <div class="tabla-notas"><table>
      <thead><tr><th>Alumno</th><th>¿La entrega?</th>${apartados.map((a) => `<th>${esc(nombreCorto(a.nombre).split(' /')[0])}</th>`).join('')}<th>Nota</th><th>Comentario</th></tr></thead>
      <tbody id="l-filas"></tbody>
    </table></div>
    <p class="estado-guardado" id="guardado">Se guarda solo.</p>
    <h2>Revisiones sin avisar · ${esc(g?.nombre || '')}</h2>
    <div class="tarjeta">
      <p class="ayuda" style="margin:0 0 8px">Cuando la pides en cualquier momento: solo apuntas si la lleva al día. No es nota; te sirve para el ajuste de actitud.</p>
      ${revisionesDe(l.grupo).length ? `<ul class="lista">${revisionesDe(l.grupo).map((r) => { const c = cuentaRevision(r); return `<li><a href="#/revision/${esc(r.id)}"><span class="crece">${esc(fechaCorta(r.fecha))}<span class="sub">${c.si} al día · ${c.no} no al día</span></span></a></li>`; }).join('')}</ul>` : ''}
      <button class="boton secundario" type="button" id="b-revision">Nueva revisión hoy</button>
    </div>
  `, { volver: '#/notas', pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  const guardar = diferido(async () => { aviso.textContent = 'Guardando…'; await D.guardar(l); aviso.textContent = `Guardado ${ahoraTexto()}`; }, 600);
  $('#b-revision').addEventListener('click', async () => {
    guardar.ya();
    const [r] = await D.guardar({ tipo: 'revisionLibreta', grupo: l.grupo, fecha: hoyISO(), filas: {} });
    ir(`#/revision/${r.id}`);
  });

  function pintar() {
    $('#l-filas').innerHTML = alumnosDe(l.grupo).map((a) => {
      const fl = l.filas[a.clave] || {};
      const e = ENTREGA.find((x) => x[0] === fl.entregada) || ENTREGA[0];
      const nota = N.notaLibreta(fl, apartados);
      return `<tr>
        <th scope="row">${nombreHTML(a.clave)}</th>
        <td><button type="button" class="asiste ${fl.entregada === false ? 'falta' : ''}" data-ent="${esc(a.clave)}">${e[1]}</button></td>
        ${apartados.map((_, i) => `<td><input type="text" inputmode="decimal" class="nota" data-clave="${esc(a.clave)}" data-ap="${i}" value="${esc(fl.apartados?.[i] ?? '')}" ${fl.entregada === false ? 'disabled' : ''}></td>`).join('')}
        <td class="calc">${fl.entregada === false ? 'No entregada' : fmt(nota)}</td>
        <td><input type="text" class="com" data-clave="${esc(a.clave)}" value="${esc(fl.comentario || '')}"></td>
      </tr>`;
    }).join('');
    $$('[data-ent]').forEach((b) => b.addEventListener('click', () => {
      const fl = (l.filas[b.dataset.ent] = l.filas[b.dataset.ent] || {});
      const i = ENTREGA.findIndex((x) => x[0] === fl.entregada);
      const sig = ENTREGA[(i + 1) % ENTREGA.length][0];
      if (sig === undefined) delete fl.entregada; else fl.entregada = sig;
      pintar();
      guardar();
    }));
    $$('#l-filas input.nota').forEach((inp) => inp.addEventListener('input', () => {
      const fl = (l.filas[inp.dataset.clave] = l.filas[inp.dataset.clave] || {});
      fl.apartados = fl.apartados || apartados.map(() => null);
      const v = N.aNumero(inp.value);
      const valido = inp.value === '' || (v !== null && v >= 0 && v <= 10);
      inp.classList.toggle('invalido', !valido);
      fl.apartados[Number(inp.dataset.ap)] = valido && inp.value !== '' ? v : null;
      if (inp.value !== '' && fl.entregada === undefined) fl.entregada = true;
      const celda = inp.closest('tr').querySelector('.calc');
      celda.textContent = fmt(N.notaLibreta(fl, apartados));
      guardar();
    }));
    $$('#l-filas input.com').forEach((inp) => inp.addEventListener('input', () => {
      (l.filas[inp.dataset.clave] = l.filas[inp.dataset.clave] || {}).comentario = inp.value;
      guardar();
    }));
  }
  $('#l-fecha').addEventListener('change', (ev) => { l.fecha = ev.target.value; guardar(); });
  window.addEventListener('hashchange', () => { if (D.obtener(l.id)) guardar.ya(); }, { once: true });
  pintar();
}

// ---------- Revisión de la libreta sin avisar: ¿la lleva al día? ----------

const revisionesDe = (codigoGrupo) => D.porTipo('revisionLibreta').filter((r) => r.grupo === codigoGrupo).sort((a, b) => b.fecha.localeCompare(a.fecha));
function cuentaRevision(r) {
  const v = Object.values(r.filas || {});
  return { si: v.filter((f) => f.alDia === true).length, no: v.filter((f) => f.alDia === false).length };
}
export function revisionesAlumno(clave) {
  const a = alumno(clave);
  if (!a) return [];
  return revisionesDe(a.grupo).filter((r) => r.filas?.[clave]?.alDia !== undefined).map((r) => ({ fecha: r.fecha, alDia: r.filas[clave].alDia, comentario: r.filas[clave].comentario || '' }));
}

export function vistaRevision(id) {
  const r = D.obtener(id);
  if (!r || r.tipo !== 'revisionLibreta') return marco('Revisión de libreta', '<p class="vacio">No encontrada.</p>', { volver: '#/notas', pestana: 'notas' });
  r.filas = r.filas || {};
  const ESTADOS = [[undefined, '—', ''], [true, 'Al día', 'aldia'], [false, 'No al día', 'falta']];
  const lib = D.porTipo('libreta').filter((x) => x.grupo === r.grupo).sort((a, b) => b.ev - a.ev)[0];
  const volver = lib ? `#/libreta/${lib.id}` : '#/notas';
  marco(`Revisión de libreta · ${grupo(r.grupo)?.nombre || ''}`, `
    <div class="tarjeta">
      <label class="campo" style="margin:0"><span>Fecha</span><input type="date" id="r-fecha" value="${esc(r.fecha)}"></label>
      <p class="ayuda" style="margin:10px 0 0">Toca para cambiar: — · Al día · No al día. No cuenta en la nota.</p>
    </div>
    <div class="tarjeta"><ul class="lista practica" id="r-filas"></ul></div>
    <p class="estado-guardado" id="guardado">Se guarda solo.</p>
    <div class="botones" style="margin-top:16px"><button class="boton peligro" type="button" id="b-borrar">Borrar esta revisión</button></div>
  `, { volver, pestana: 'notas', editable: true });
  const aviso = $('#guardado');
  const guardar = diferido(async () => { aviso.textContent = 'Guardando…'; await D.guardar(r); aviso.textContent = `Guardado ${ahoraTexto()}`; }, 500);
  function pintar() {
    $('#r-filas').innerHTML = alumnosDe(r.grupo).map((a) => {
      const f = r.filas[a.clave] || {};
      const e = ESTADOS.find((x) => x[0] === f.alDia) || ESTADOS[0];
      return `<li class="fila-alumno"><div class="item">
        <span class="crece clave">${nombreCortoHTML(a.clave)}</span>
        <button type="button" class="asiste ancho ${e[2]}" data-al="${esc(a.clave)}">${e[1]}</button>
        <button type="button" class="coment ${f.comentario ? 'activo' : ''}" data-com="${esc(a.clave)}" title="Comentario">💬</button>
      </div>${f.verComentario || f.comentario ? `<input type="text" class="comentario" data-comentario="${esc(a.clave)}" placeholder="Comentario" value="${esc(f.comentario || '')}">` : ''}</li>`;
    }).join('');
    $$('[data-al]').forEach((b) => b.addEventListener('click', () => {
      const f = (r.filas[b.dataset.al] = r.filas[b.dataset.al] || {});
      const i = ESTADOS.findIndex((x) => x[0] === f.alDia);
      const sig = ESTADOS[(i + 1) % ESTADOS.length][0];
      if (sig === undefined) delete f.alDia; else f.alDia = sig;
      pintar(); guardar();
    }));
    $$('[data-com]').forEach((b) => b.addEventListener('click', () => {
      (r.filas[b.dataset.com] = r.filas[b.dataset.com] || {}).verComentario = true;
      pintar();
      raiz().querySelector(`[data-comentario="${CSS.escape(b.dataset.com)}"]`)?.focus();
    }));
    $$('[data-comentario]').forEach((inp) => inp.addEventListener('input', () => { r.filas[inp.dataset.comentario].comentario = inp.value; guardar(); }));
  }
  $('#r-fecha').addEventListener('change', (ev) => { r.fecha = ev.target.value; guardar(); });
  $('#b-borrar').addEventListener('click', async () => {
    if (!confirm('¿Borrar esta revisión?')) return;
    guardar.cancelar(); await D.borrar(r.id); ir(volver);
  });
  window.addEventListener('hashchange', () => { if (D.obtener(r.id)) guardar.ya(); }, { once: true });
  pintar();
}

// ---------- Notas por módulo ----------

let modNotas = null;
let evNotas = 1;

function marcasDeModulo(codigoModulo, clave) {
  const r = { destaca: 0, mal: 0, ausente: 0 };
  for (const s of D.porTipo('sesion')) if (s.modulos?.includes(codigoModulo) && s.marcas?.[clave]) r[s.marcas[clave]]++;
  return r;
}

export function vistaNotas() {
  const mods = modulos();
  if (!modNotas || !modulo(modNotas)) modNotas = mods[0]?.codigo;
  const m = modulo(modNotas);
  fijarModulos([m.codigo]);
  if (evNotas > m.evaluaciones) evNotas = 1;
  const c = ctx();
  const filas = alumnosDe(m.grupo).map((a) => { const b = N.notaBoletin(m, evNotas, a.clave, c); return { a, e: b.ce, b }; });
  const modelo = N.modeloBoletin(m, evNotas, c);
  const evaluables = [
    ...D.porTipo('calificacion').filter((x) => (x.instrumento === 'USO' && x.ev ? Number(x.ev) === evNotas && N.modulosComunes(m.codigo, mods).includes(x.modulo) : x.modulo === m.codigo && (x.ces || []).some((code) => m.ce.find((y) => y.codigo === code)?.ev === evNotas)))
      .map((x) => ({ fecha: x.fecha, titulo: x.titulo || N.INSTRUMENTOS[x.instrumento], sub: `${N.INSTRUMENTOS[x.instrumento]} · ${(x.ces || []).join(', ')}`, href: `#/calificacion/${x.id}` })),
    ...D.porTipo('practica').filter((x) => (x.ces || []).some((y) => y.modulo === m.codigo && m.ce.find((z) => z.codigo === y.codigo)?.ev === evNotas))
      .map((x) => ({ fecha: x.fecha, titulo: 'Práctica', sub: (x.ces || []).filter((y) => y.modulo === m.codigo).map((y) => y.codigo).join(', '), href: `#/practica/${x.id}` })),
  ].sort((x, y) => y.fecha.localeCompare(x.fecha));

  marco('Notas', `
    <div class="segmento">${mods.map((x) => `<button type="button" data-mod="${esc(x.codigo)}" data-color="${colorModulo(x.codigo)}" class="${x.codigo === m.codigo ? 'activo' : ''}">${puntoModulo(x.codigo)}${esc(etiqueta(x.codigo))}</button>`).join('')}</div>
    <div class="segmento">${Array.from({ length: m.evaluaciones }, (_, i) => i + 1).map((n) => `<button type="button" data-ev="${n}" class="${n === evNotas ? 'activo' : ''}">${evTexto(n)}</button>`).join('')}</div>
    <p class="ayuda">${esc(etiqueta(m.codigo))} · ${esc(m.nombre)} · ${esc(grupo(m.grupo)?.nombre || '')} · RA de esta evaluación: ${m.ra.filter((r) => r.ev === evNotas).map((r) => esc(r.codigo)).join(', ')}</p>
    <div class="botones dos">
      <a class="boton" href="#/evaluacion/${esc(m.codigo)}?ev=${evNotas}">Cálculo por CE y RA o por apartados (${evTexto(evNotas)})</a>
      <a class="boton secundario" href="#/encargados/${esc(m.codigo)}?ev=${evNotas}">Prácticas del encargado (${evTexto(evNotas)})</a>
    </div>
    ${(() => {
      const exs = D.porTipo('examen').filter((x) => x.modulo === m.codigo && !x.modeloDe && (Number(x.ev) === evNotas || x.clase === 'final' || x.clase === 'extraordinaria'));
      const fam = (x) => D.porTipo('examen').filter((y) => y.id === x.id || y.modeloDe === x.id).map((y) => y.modelo || 'A').sort().join(', ');
      const hechas = (x) => Object.values(D.porTipo('correccion').find((c) => c.examen === x.id)?.filas || {}).filter((f) => f.respuestas).length;
      return `<h2>Examen teórico de la ${evTexto(evNotas)}</h2>
        <p class="ayuda">Prueba escrita: cuenta en el apartado «Examen teórico» (${Math.round(N.PARTES[0].peso * 100)} %) y en los CE de prueba escrita. El examen práctico final va aparte, en «Calificar trabajo, OD o examen práctico».</p>
        ${exs.length ? exs.map((x) => `<div class="tarjeta examen-teorico"><strong>${esc(x.titulo || 'Examen')}</strong><span class="sub">${x.clase === 'final' || x.clase === 'extraordinaria' ? 'Final · ' : x.clase === 'recuperacion' ? 'Recuperación · ' : ''}modelos ${esc(fam(x))} · ${(x.preguntas || []).length} preguntas · ${hechas(x)} tablillas corregidas</span>
          <div class="botones dos"><a class="boton secundario" href="#/examen/${esc(x.id)}">Ver el examen</a><a class="boton" href="#/correccion/${esc(x.id)}">Corregir tablillas y notas</a></div></div>`).join('') : '<p class="vacio">No hay examen teórico de esta evaluación. Créalo en Más → Exámenes.</p>'}`;
    })()}
    <div class="botones dos">
      <button class="boton" type="button" id="b-cal">Calificar trabajo, OD o examen práctico</button>
      <button class="boton secundario" type="button" id="b-lib">Libreta de la ${evTexto(evNotas)}</button>
      <button class="boton secundario" type="button" id="b-faltas">Faltas de la ${evTexto(evNotas)}</button>
      <a class="boton secundario" href="#/final/${esc(m.codigo)}">Nota final y recuperaciones</a>
      ${CIFEAFARM_CE.some((x) => N.modulosComunes(m.codigo, mods).includes(x.modulo)) ? '<a class="boton secundario" href="#/cifeafarm">Uso de CIFEAFARM</a>' : ''}
    </div>
    <h2>Alumnos</h2>
    <div class="tabla-notas resumen"><table>
      <thead><tr><th>Alumno</th><th>Real<br><small>CE/RA</small></th><th>Real<br><small>apartados</small></th><th>Boletín<br><small>${modelo === 'apartados' ? 'apartados' : 'CE/RA'}</small></th>${m.ra.filter((r) => r.ev === evNotas).map((r) => `<th>${esc(r.codigo)}</th>`).join('')}<th>Ajuste</th></tr></thead>
      <tbody>${filas.map(({ a, e, b }) => `<tr data-ir="#/nota-alumno/${esc(m.codigo)}/${esc(a.clave)}?ev=${evNotas}">
        <th scope="row"><a href="#/nota-alumno/${esc(m.codigo)}/${esc(a.clave)}?ev=${evNotas}">${nombreHTML(a.clave)}</a></th>
        <td><strong>${fmt(e.real)}</strong></td>
        <td>${fmt(b.ap.real)}${b.ap.real !== null && !b.ap.completa ? '<small>*</small>' : ''}</td>
        <td class="${b.perdidaEC || (b.boletin !== null && b.boletin < 5) ? 'bajo' : ''}">${b.boletinTexto}${b.boletin !== null && !b.completa && !b.perdidaEC ? '<small>*</small>' : ''}</td>
        ${e.ras.map((r) => `<td class="${r.valor !== null && r.valor < 5 ? 'bajo' : ''}">${fmt(r.valor, 1)}</td>`).join('')}
        <td>${e.ajuste ? (e.ajuste > 0 ? '+' : '') + fmt(e.ajuste, 1) : ''}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <p class="ayuda">Al boletín de esta evaluación va el ${modelo === 'apartados' ? 'cálculo por apartados' : 'cálculo por CE y RA'}; se cambia en «Cálculo por CE y RA o por apartados». * Provisional: faltan CE por calificar (o algún apartado). NE: ha superado el límite de faltas (${num(N.limiteFaltas(m))} h) o no ha entregado la libreta. Toca un alumno para ver el detalle y poner el ajuste de actitud.</p>
    <details class="tarjeta" id="d-excel">
      <summary><strong>Descargar en Excel</strong> <span class="sub" style="display:inline">${esc(etiqueta(m.codigo))} · ${evTexto(evNotas)}</span></summary>
      <label class="casilla" style="margin:10px 0"><input type="checkbox" id="x-nombres" ${nombresOcultos() ? '' : 'checked'}> Con los nombres de los alumnos (si no, solo las claves)</label>
      <button class="boton" type="button" data-xls="">Todas las tablas en un archivo (una hoja por tabla)</button>
      <p class="ayuda" style="margin:10px 0 6px">O cada tabla en su propio archivo:</p>
      <div class="botones dos">${XN.TABLAS.map(([id, t]) => `<button class="boton secundario" type="button" data-xls="${esc(id)}">${esc(t)}</button>`).join('')}</div>
      <p class="ayuda" style="margin:8px 0 0">El Excel se hace en este aparato. Con nombres, el archivo lleva datos de los alumnos: guárdalo con cuidado.</p>
    </details>
    <h2>Calificaciones de esta evaluación</h2>
    <div class="tarjeta">${evaluables.length ? `<ul class="lista">${evaluables.map((x) => `<li><a href="${esc(x.href)}"><span class="crece">${esc(fechaCorta(x.fecha))} · ${esc(x.titulo)}<span class="sub">${esc(x.sub)}</span></span></a></li>`).join('')}</ul>` : '<p class="vacio">Todavía ninguna. Las prácticas se califican desde cada sesión.</p>'}</div>
  `, { pestana: 'notas' });
  $$('[data-mod]').forEach((b) => b.addEventListener('click', () => { modNotas = b.dataset.mod; vistaNotas(); }));
  $$('[data-ev]').forEach((b) => b.addEventListener('click', () => { evNotas = Number(b.dataset.ev); vistaNotas(); }));
  $('#b-cal').addEventListener('click', () => nuevaCalificacion({ modulo: m.codigo }));
  $('#b-lib').addEventListener('click', () => abrirLibreta(m.grupo, evNotas));
  $('#b-faltas').addEventListener('click', () => Cierre.abrirFaltas(m.codigo, evNotas));
  $$('[data-xls]').forEach((b) => b.addEventListener('click', async () => {
    const texto = b.textContent;
    b.disabled = true; b.textContent = 'Preparando el Excel…';
    try { await XN.descargar(m.codigo, evNotas, b.dataset.xls || null, { conNombres: $('#x-nombres').checked }); } catch (e) { alert(`No se ha podido generar el Excel: ${e.message}`); }
    b.disabled = false; b.textContent = texto;
  }));
  $$('tr[data-ir]').forEach((tr) => tr.addEventListener('click', (ev) => { if (ev.target.tagName !== 'A') ir(tr.dataset.ir); }));
}

// ---------- Detalle de un alumno en un módulo ----------

function cabeceraNotas(e) {
  return `<div><span class="sub">Nota real</span><strong class="grande">${fmt(e.real)}</strong></div>
      <div><span class="sub">Boletín por CE/RA</span><strong class="grande ${e.perdidaEC || (e.boletin !== null && e.boletin < 5) ? 'bajo' : ''}">${e.boletinTexto}</strong></div>
      <div><span class="sub">Estado</span><strong>${e.completa ? (e.faltanCE ? `Faltan ${e.faltanCE} CE` : 'Completa') : 'Provisional'}</strong></div>`;
}

export function vistaNotaAlumno(codigoModulo, clave, q) {
  const m = modulo(codigoModulo);
  const a = alumno(clave);
  if (!m || !a) return marco('Notas', '<p class="vacio">No encontrado.</p>', { volver: '#/notas', pestana: 'notas' });
  const ev = Number(q.ev || 1);
  const e = N.notaEvaluacion(m, ev, clave, ctx());
  const marcas = marcasDeModulo(m.codigo, clave);
  let aj = D.porTipo('ajuste').find((x) => x.modulo === m.codigo && Number(x.ev) === ev);

  marco(`${nombre(clave)} · ${etiqueta(m.codigo)}`, `
    <div class="segmento">${Array.from({ length: m.evaluaciones }, (_, i) => i + 1).map((n) => `<a class="${n === ev ? 'activo' : ''}" href="#/nota-alumno/${esc(m.codigo)}/${esc(clave)}?ev=${n}">${evTexto(n)}</a>`).join('')}</div>
    <div class="tarjeta notas-cabecera" id="cabecera-notas">${cabeceraNotas(e)}</div>
    ${(() => { const b = N.notaBoletin(m, ev, clave, ctx()); return `<a class="tarjeta enlace-fila" href="#/apartados-alumno/${esc(m.codigo)}/${esc(clave)}?ev=${ev}"><span class="crece">Nota por apartados: <strong>${fmt(b.ap.real)}</strong> (boletín ${b.ap.boletinTexto})<span class="sub">Al boletín va: ${esc(N.MODELOS[b.modelo])}. Toca para ver examen, prácticas, libreta y actitud.</span></span><span aria-hidden="true">›</span></a>`; })()}
    ${e.perdidaEC ? `<p class="mensaje aviso">Ha superado el límite de faltas (${num(e.faltas.total)} h de ${num(e.faltas.limite)} h): pierde la evaluación continua y el boletín es NE.</p>` : ''}
    ${e.sinLibreta ? '<p class="mensaje aviso">No ha entregado la libreta de prácticas: las prácticas de esta evaluación quedan sin evaluar y el boletín es NE hasta que la entregue.</p>' : ''}
    ${e.raBajo ? '<p class="mensaje aviso">Tiene algún RA por debajo de 5: el boletín no puede pasar de 4.</p>' : ''}

    <h2>Actitud y participación</h2>
    <div class="tarjeta">
      <p class="ayuda" style="margin:0 0 8px">En las sesiones de ${esc(etiqueta(m.codigo))}: <strong>+${marcas.destaca}</strong> destaca · <strong>−${marcas.mal}</strong> comportamiento · <strong>∅${marcas.ausente}</strong> no estaba. Faltas sin justificar: <strong>${num(N.faltasDe(m, ev, clave, ctx()).injustificadas)} h</strong> en esta evaluación (${num(e.faltas.injustificadas)} h en el curso).${(() => { const rv = revisionesAlumno(clave); return rv.length ? ` Libreta pedida sin avisar: ${rv.map((x) => `${esc(fechaCorta(x.fecha))} <strong>${x.alDia ? 'al día' : 'no al día'}</strong>`).join(' · ')}.` : ''; })()}</p>
      <label class="campo" style="margin:0"><span>Ajuste de la ${evTexto(ev)} (de −1 a +1)</span>
        <input type="number" id="ajuste" min="-1" max="1" step="0.1" inputmode="decimal" value="${e.ajuste || ''}" placeholder="0">
      </label>
      <p class="estado-guardado" id="guardado"></p>
    </div>

    <h2>Resultados de aprendizaje</h2>
    ${e.ras.map((r) => `<details class="ra">
      <summary><div class="fila"><strong class="crece">${esc(r.codigo)} · ${fmt(r.valor)}</strong><span class="chip">${Math.round(r.peso * 100)} %</span>${r.faltan ? `<span class="chip neutro">faltan ${r.faltan}</span>` : ''}</div></summary>
      ${r.ces.map((c) => `<div class="ce">
        <div class="cab"><span class="cod">${esc(c.codigo)}</span><span class="chip neutro">${esc(c.instrumento)}</span><span class="chip neutro">${Math.round(c.peso * 100)} %</span><strong style="margin-left:auto">${fmt(c.valor)}</strong></div>
        ${c.estado ? `<div class="sub">${esc(c.estado)}</div>` : ''}
        ${c.aportes.length ? `<div class="aportes">${c.aportes.map((x) => `<span>${x.fecha ? esc(fechaCorta(x.fecha)) + ' · ' : ''}${esc(x.motivo)}: ${fmt(x.valor)}${x.peso === 2 ? ' ×2' : ''}</span>`).join('')}</div>` : ''}
      </div>`).join('')}
    </details>`).join('')}
  `, { volver: '#/notas', pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  const guardar = diferido(async (valor) => {
    if (!aj) [aj] = await D.guardar({ tipo: 'ajuste', modulo: m.codigo, ev, filas: {} });
    if (valor === null) delete aj.filas[clave]; else aj.filas[clave] = valor;
    await D.guardar(aj);
    aviso.textContent = `Guardado ${ahoraTexto()}.`;
    $('#cabecera-notas').innerHTML = cabeceraNotas(N.notaEvaluacion(m, ev, clave, ctx()));
  }, 700);
  $('#ajuste').addEventListener('input', (ev) => {
    const v = N.aNumero(ev.target.value);
    const valido = ev.target.value === '' || (v !== null && v >= -1 && v <= 1);
    ev.target.classList.toggle('invalido', !valido);
    if (valido) guardar(ev.target.value === '' ? null : v);
  });
}

// ---------- Resumen para la ficha del alumno ----------

export function resumenAlumno(clave) {
  const a = alumno(clave);
  if (!a) return '';
  const c = ctx();
  return modulos().filter((m) => m.grupo === a.grupo).map((m) => `
    <div class="tarjeta">
      <div class="titulo">${esc(etiqueta(m.codigo))} · ${esc(m.nombre)}</div>
      <div class="evaluaciones">${Array.from({ length: m.evaluaciones }, (_, i) => i + 1).map((ev) => {
        const e = N.notaBoletin(m, ev, clave, c);
        return `<a href="#/nota-alumno/${esc(m.codigo)}/${esc(clave)}?ev=${ev}"><span class="sub">${evTexto(ev)}</span><strong>${fmt(e.real)}</strong><span class="sub">Boletín ${e.boletinTexto}${e.boletin !== null && !e.completa && !e.perdidaEC ? '*' : ''}${e.modelo === 'apartados' ? ' · apartados' : ''}</span></a>`;
      }).join('')}</div>
    </div>`).join('');
}

// ---------- Informes de encargado pendientes (para Hoy) ----------

export function informesPendientesHTML() {
  const filas = [];
  for (const p of D.porTipo('practica')) {
    const sesion = p.sesion ? D.obtener(p.sesion) : null;
    for (const [clave, f] of Object.entries(p.filas || {})) {
      if (f.rol !== 'encargado') continue;
      const plazo = E.plazoInforme(p.fecha, sesion?.fin);
      if (!f.informe) filas.push({ p, clave, texto: new Date() > plazo ? '<strong class="vencido">Fuera de plazo</strong>' : `Plazo hasta ${esc(plazo.toLocaleString('es-ES', { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))}` });
      else if (f.informe !== 'noEntregado' && N.notaEncargadoDia(f) === null) filas.push({ p, clave, texto: 'Informe recibido: faltan ítems por poner' });
    }
  }
  if (!filas.length) return '';
  filas.sort((a, b) => a.p.fecha.localeCompare(b.p.fecha));
  return `<h2>Informes de encargado · ${filas.length}</h2>
    <div class="tarjeta">${filas.map((x) => `<a class="item enlace-fila" href="#/practica/${esc(x.p.id)}"><span class="crece">${nombreHTML(x.clave)}<span class="sub">Práctica del ${esc(fechaCorta(x.p.fecha))} · ${x.texto}</span></span><span aria-hidden="true">›</span></a>`).join('')}</div>`;
}
