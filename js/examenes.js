// Pantallas de exámenes: lista, ficha del examen (datos, CE, petición a Claude, importar, preguntas, informe y descargas).
import * as D from './datos.js';
import * as X from './examen-nucleo.js';
import { word, htmlImprimir, tituloPorDefecto } from './examen-doc.js';
import { extraerTexto } from './material.js';
import * as Docs from './documentos.js';
import { esc, modulo, modulos, grupo, etiqueta, hoyISO, fechaCorta, ir, diferido, primeraLinea } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }
const raiz = () => document.getElementById('app');
const $ = (sel) => raiz().querySelector(sel);
const $$ = (sel) => [...raiz().querySelectorAll(sel)];
const num = (v) => String(Math.round(v * 100) / 100).replace('.', ',');

const plantilla = () => D.uno('plantillaExamen') || {};
const ctxDe = (ex) => { const m = modulo(ex.modulo); return { modulo: m, grupo: grupo(m?.grupo), plantilla: plantilla() }; };
const evTexto = (ex) => (ex.clase === 'final' || ex.clase === 'extraordinaria' ? X.TIPOS_EXAMEN[ex.clase] : `${ex.ev}.ª ev.${ex.clase === 'recuperacion' ? ' · recuperación' : ''}`);

async function copiar(texto, aviso) {
  try { await navigator.clipboard.writeText(texto); aviso.textContent = 'Copiado. Pégalo en el chat del proyecto DIACLASHOM.'; } catch {
    // Sin permiso para copiar: se muestra el texto ya seleccionado para copiarlo a mano.
    aviso.innerHTML = `No se ha podido copiar solo. Copia este texto (ya está seleccionado):<textarea class="peticion" readonly rows="8">${esc(texto)}</textarea>`;
    const t = aviso.querySelector('textarea');
    t.focus(); t.select();
  }
}

// ---------- Lista ----------

export function vistaExamenes() {
  const lista = D.porTipo('examen').sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''));
  const pl = plantilla();
  marco('Exámenes', `
    ${lista.length ? `<div class="tarjeta"><ul class="lista">${lista.map((ex) => {
      const m = modulo(ex.modulo);
      const c = m ? X.cobertura(m, ex) : null;
      return `<li><a href="#/examen/${esc(ex.id)}"><span class="crece">${esc(ex.titulo || 'Examen')}${ex.modelo ? ` · <strong>Modelo ${esc(ex.modelo)}</strong>` : ''} · ${esc(m?.sigla || ex.modulo)}<span class="sub">${esc(etiqueta(ex.modulo))} · ${esc(evTexto(ex))} · ${esc(fechaCorta(ex.fecha))} · ${(ex.preguntas || []).length} preguntas${c && c.usados.length ? ` · ${c.usados.length} CE${c.otrasEv.ces.length ? ` (${c.otrasEv.ces.length} de otras evaluaciones)` : ''}` : ''}</span></span></a></li>`;
    }).join('')}</ul></div>` : '<p class="vacio">Aún no hay exámenes.</p>'}

    <h2>Nuevo examen</h2>
    <form class="tarjeta formulario" id="f-nuevo" autocomplete="off">
      <label class="campo"><span>Módulo</span><select name="modulo">${modulos().map((m) => `<option value="${esc(m.codigo)}">${esc(etiqueta(m.codigo))} · ${esc(grupo(m.grupo)?.nombre || '')}</option>`).join('')}</select></label>
      <div class="rejilla-2">
        <label class="campo"><span>Evaluación</span><select name="ev"></select></label>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${hoyISO()}"></label>
      </div>
      <fieldset class="campo"><legend>Tipo</legend><div class="opciones">${Object.entries(X.TIPOS_EXAMEN).map(([k, t], i) => `<label class="opcion"><input type="radio" name="tipo" value="${k}" ${i ? '' : 'checked'}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>
      <div class="botones"><button class="boton" type="submit">Crear examen</button></div>
    </form>

    <h2>Datos fijos de la portada</h2>
    <form class="tarjeta formulario" id="f-plantilla" autocomplete="off">
      <label class="campo"><span>Líneas del ciclo (debajo del título)</span><textarea name="ciclo" rows="2">${esc(pl.ciclo || 'CICLO FORMATIVO DE GRADO SUPERIOR\nTÉCNICO SUPERIOR EN GANADERÍA Y ASISTENCIA EN SANIDAD ANIMAL.')}</textarea></label>
      <label class="campo"><span>Centro (delante de la fecha)</span><input name="centro" value="${esc(pl.centro || 'C.I.F.E.A. Lorca')}"></label>
      <label class="campo"><span>Avisos que añadir siempre (uno por línea, subrayados)</span><textarea name="instrucciones" rows="3" placeholder="Ej.: No se permite el uso del móvil.">${esc(pl.instrucciones || '')}</textarea></label>
      <p class="estado-guardado" id="g-plantilla">Se guarda solo.</p>
    </form>
  `, { volver: '#/ajustes', pestana: 'notas' });

  const f = $('#f-nuevo');
  const evs = () => { const m = modulo(f.modulo.value); f.ev.innerHTML = Array.from({ length: m?.evaluaciones || 1 }, (_, i) => `<option value="${i + 1}">${i + 1}.ª evaluación</option>`).join(''); };
  evs();
  f.modulo.addEventListener('change', evs);
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(f);
    const m = modulo(fd.get('modulo'));
    const tipo = fd.get('tipo');
    const ev = Number(fd.get('ev'));
    const [ex] = await D.guardar({
      tipo: 'examen', modulo: m.codigo, ev, clase: tipo, fecha: fd.get('fecha'),
      titulo: tituloPorDefecto(tipo, ev), material: [],
      puntosTest: 6, penaliza: 3, preguntas: [], pedido: { test: 20, desarrollo: 3, nivel: 'medio-alto', notas: '' },
    });
    ir(`#/examen/${ex.id}`);
  });
  const fp = $('#f-plantilla');
  const guardarPl = diferido(async () => {
    const fd = new FormData(fp);
    const reg = D.uno('plantillaExamen') || { tipo: 'plantillaExamen' };
    for (const k of ['centro', 'ciclo', 'instrucciones']) reg[k] = fd.get(k);
    await D.guardar(reg);
    $('#g-plantilla').textContent = 'Guardado.';
  }, 600);
  fp.addEventListener('input', guardarPl);
}

// ---------- Petición a Claude ----------

function materialDado(ex, m) {
  const sesiones = D.porTipo('sesion').filter((s) => s.modulos?.includes(m.codigo) && (!ex.fecha || s.fecha <= ex.fecha));
  const porUT = new Map();
  for (const s of sesiones) {
    const k = s.ut || 'Sin UT';
    const u = porUT.get(k) || { sesiones: 0, ces: new Set(), desde: s.fecha, hasta: s.fecha };
    u.sesiones++;
    for (const c of s.ces || []) if (c.modulo === m.codigo) u.ces.add(c.codigo);
    if (s.fecha < u.desde) u.desde = s.fecha;
    if (s.fecha > u.hasta) u.hasta = s.fecha;
    porUT.set(k, u);
  }
  return [...porUT.entries()].sort((a, b) => a[0].localeCompare(b[0], 'es', { numeric: true }));
}

// Lo que Luis escribe sobre cómo quiere (y no quiere) las preguntas: va en todas las peticiones del examen.
function indicaciones(ped = {}) {
  return [
    ...(ped.notas?.trim() ? ['', `Cómo quiere Luis las preguntas (cúmplelo): ${ped.notas.trim()}`] : []),
    ...(ped.evitar?.trim() ? ['', `Cómo NO las quiere (evítalo en todas): ${ped.evitar.trim()}`] : []),
  ];
}

// Reparto de preguntas por archivo del material («UT2.docx: 30»).
function repartoPeticion(ex) {
  const con = (ex.material || []).filter((a) => Number(a.preguntas) > 0);
  if (!con.length) return [];
  const total = Number(ex.pedido?.test ?? 20) + Number(ex.pedido?.desarrollo ?? 3);
  const suma = con.reduce((t, a) => t + Number(a.preguntas), 0);
  const resto = (ex.material || []).filter((a) => !(Number(a.preguntas) > 0));
  return ['', 'Reparto de preguntas por archivo del material (test y desarrollo juntas; respétalo):',
    ...con.map((a) => `- ${a.nombre}: ${Number(a.preguntas)} pregunta${Number(a.preguntas) === 1 ? '' : 's'}`),
    ...(resto.length && suma < total ? [`- El resto (${total - suma}), repartidas entre: ${resto.map((a) => a.nombre).join(', ')}.`] : [])];
}

export function textoReparto(ex) {
  const total = Number(ex.pedido?.test ?? 20) + Number(ex.pedido?.desarrollo ?? 3);
  const suma = (ex.material || []).reduce((t, a) => t + (Number(a.preguntas) > 0 ? Number(a.preguntas) : 0), 0);
  if (!suma) return 'Si quieres más preguntas de un archivo, pon cuántas a su lado («preg.»). Vacío = las que salgan.';
  if (suma > total) return `<span class="vencido">Has repartido ${suma} preguntas y el examen tiene ${total}: sube el número de preguntas o baja el reparto.</span>`;
  return `Repartidas ${suma} de ${total} preguntas${suma < total ? `; las otras ${total - suma} salen de los archivos sin número` : ''}.`;
}

export function textoPeticion(ex) {
  const m = modulo(ex.modulo);
  const obj = X.cesObjetivo(m, ex);
  const ped = ex.pedido || {};
  const mat = materialDado(ex, m);
  return [
    `DIACLASHOM · Petición de examen (id: ${ex.id})`,
    `Módulo: ${etiqueta(m.codigo)} · ${m.nombre} · ${grupo(m.grupo)?.nombre || ''}`,
    `Examen: ${X.TIPOS_EXAMEN[ex.clase]} · ${evTexto(ex)} · ${ex.fecha ? ex.fecha.split('-').reverse().join('/') : ''}`,
    `Preguntas: ${ped.test ?? 20} tipo test (4 opciones, una sola correcta, distractores plausibles y relacionados con lo que se pregunta, sin dudas al corregir) y ${ped.desarrollo ?? 3} de desarrollo corto con sus ideas clave. Nivel de Grado Superior, ${ped.nivel || 'medio-alto'}.`,
    Number(ped.desarrollo ?? 3) && Number(ped.test ?? 20)
      ? `Puntuación: test ${num(ex.puntosTest ?? 6)} puntos${Number(ex.penaliza) ? ` (cada error resta 1/${ex.penaliza})` : ' (sin penalización)'} y desarrollo ${num(ex.puntosDesarrollo ?? Math.max(0, 10 - Number(ex.puntosTest ?? 6)))} puntos.`
      : Number(ped.test ?? 20) ? `Puntuación: solo test, sobre 10 con la fórmula (A − E/${Number(ex.penaliza) || 3}) × 10 / nº de preguntas.` : 'Puntuación: solo desarrollo, sobre 10.',
    'Redacción: no preguntar por el nombre o el número de leyes y normas (pueden aparecer como apoyo en el enunciado o en las respuestas); no escribir «según los apuntes» ni «según el material».',
    '',
    ...(X.cesAMano(ex)
      ? ['CE que debe cubrir (elegidos por el profesor), el máximo posible:', ...obj.map((c) => `- ${c.codigo} (${c.ra}, ${c.ut}, ${X.evaluacionTexto(c.ev)}): ${c.texto}`)]
      : [
        'CE: elígelos tú según el material de este examen, sean de la evaluación que sean. En este módulo los CE no se pueden acotar a un solo tema y se trabajan a lo largo de todo el curso: asocia cada pregunta al CE del módulo que mejor encaje con lo que pregunta, abarcando el máximo de CE distintos que trate el material.',
        'Todas las preguntas cuentan para la nota del examen, también las de CE de otras evaluaciones (se vuelven a dar porque hacen falta para entender lo de esta evaluación).',
        'CE del módulo (código, RA, UT, evaluación e instrumento según la programación):',
        ...m.ce.map((c) => `- ${c.codigo} (${c.ra}, ${c.ut}, ${X.evaluacionTexto(c.ev)}, ${c.instrumento}): ${c.texto}`),
      ]),
    '',
    mat.length ? 'Material dado hasta la fecha según el diario:' : 'El diario no tiene sesiones de este módulo hasta la fecha del examen.',
    ...mat.map(([ut, u]) => `- ${ut}: ${u.sesiones} ${u.sesiones > 1 ? 'sesiones' : 'sesión'} (${u.desde.split('-').reverse().join('/')}–${u.hasta.split('-').reverse().join('/')})${u.ces.size ? `, CE trabajados: ${[...u.ces].join(', ')}` : ''}`),
    ...repartoPeticion(ex),
    ...indicaciones(ped),
    '',
    'Fuente: en cada pregunta pon "fuente" con el documento y el apartado del material donde está la respuesta (por ejemplo «UT1, apartado 1.2.2 (IDTB)»), para poder enseñárselo al alumno si reclama.',
    'Devuélvelo en el formato JSON de DIACLASHOM ("diaclashom": "examen"), con RA, CE, nivel y fuente en cada pregunta.',
    ...((ex.material || []).length ? ['', `MATERIAL DE CLASE (${ex.material.length} archivo${ex.material.length > 1 ? 's' : ''}, texto sacado en la app):`,
      ...ex.material.map((a) => `\n===== ${a.nombre} =====\n${a.texto}`)] : []),
  ].join('\n');
}

function textoCambio(ex, n, que) {
  const q = ex.preguntas[n - 1];
  const m = modulo(ex.modulo);
  const json = JSON.stringify({ n, ...q }, null, 1);
  return [
    `DIACLASHOM · Cambio en el examen ${ex.id} (${etiqueta(m.codigo)} · ${evTexto(ex)}${ex.modelo ? ` · Modelo ${ex.modelo}` : ''})`,
    que === 'nivel' ? `Sube el nivel de la pregunta ${n}: más exigente para Grado Superior, mismo CE (${q.ce}), ${q.tipo === 'test' ? 'distractores más finos pero sin ambigüedad' : 'que exija relacionar y justificar'}.`
      : que === 'reformular' ? `Reformula la pregunta ${n} para que no sea igual que en el otro modelo: mismo CE (${q.ce}), mismo contenido y mismo nivel, con el enunciado redactado de otra forma${q.tipo === 'test' ? ' y cambiando al menos dos de las respuestas incorrectas por otras igual de plausibles' : ' y las ideas clave adaptadas'}.`
      : `Cambia la pregunta ${n} por otra distinta del mismo tipo (${q.tipo}) y del mismo CE (${q.ce}).`,
    'Incluye "fuente" (documento y apartado del material donde está la respuesta). Devuélvela en JSON de DIACLASHOM con "n": ' + n + ' para que sustituya a la actual.',
    ...indicaciones(ex.pedido),
    '',
    'Pregunta actual:',
    json,
  ].join('\n');
}

// Petición para que Claude diga dónde está en el material la respuesta de cada pregunta que aún no tiene fuente.
export function textoFuentes(ex) {
  const m = modulo(ex.modulo);
  const faltan = ex.preguntas.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => !q.fuente);
  return [
    `DIACLASHOM · Fuentes del examen (id: ${ex.id}) · ${etiqueta(m.codigo)} · ${evTexto(ex)}${ex.modelo ? ` · Modelo ${ex.modelo}` : ''}`,
    `Para cada una de estas ${faltan.length} preguntas, di dónde está su respuesta en el material de clase: documento y apartado (por ejemplo «UT1, apartado 1.2.2 (IDTB)»). Es para enseñárselo a un alumno si reclama, así que tiene que ser el sitio exacto. Si la respuesta no está en el material, dilo en la fuente en lugar de inventar un apartado.`,
    'Devuélvelo como archivo .json con este formato: {"diaclashom":"examen","examen":"' + ex.id + '","fuentes":[{"n":1,"enunciado":"(el enunciado tal cual)","fuente":"…"}]}',
    '',
    'PREGUNTAS (con la respuesta correcta):',
    JSON.stringify(faltan.map(({ q, n }) => (q.tipo === 'test' ? { n, enunciado: q.enunciado, correcta: q.opciones[q.correcta], ce: q.ce } : { n, enunciado: q.enunciado, ideasClave: q.ideasClave, ce: q.ce })), null, 1),
    ...((ex.material || []).length ? ['', `MATERIAL DE CLASE (${ex.material.length} archivo${ex.material.length > 1 ? 's' : ''}):`, ...ex.material.map((a) => `\n===== ${a.nombre} =====\n${a.texto}`)] : []),
  ].join('\n');
}

// Petición para reescribir un modelo entero (B, C…) a partir de sus preguntas actuales.
export function textoModelo(ex) {
  const m = modulo(ex.modulo);
  const base = ex.modeloDe ? D.obtener(ex.modeloDe) : null;
  const pt = X.puntuacion(ex);
  return [
    `DIACLASHOM · Reformular el modelo ${ex.modelo || 'B'} (id: ${ex.id})${base ? `, hecho a partir del examen ${base.id}` : ''}`,
    `Módulo: ${etiqueta(m.codigo)} · ${m.nombre} · ${grupo(m.grupo)?.nombre || ''} · ${X.TIPOS_EXAMEN[ex.clase]} · ${evTexto(ex)}`,
    `Reescribe las ${ex.preguntas.length} preguntas (${pt.nTest} de test y ${pt.nDes} de desarrollo) para que este modelo no sea igual que el otro: cada una con su mismo número, tipo, CE y nivel, el enunciado redactado de otra forma${pt.nTest ? ' y, en el test, cambiando al menos dos de las respuestas incorrectas por otras igual de plausibles' : ''}. Si una pregunta se presta poco a reformularse, sustitúyela por otra equivalente del mismo CE.`,
    'Redacción: no preguntar por el nombre o el número de leyes y normas (pueden aparecer como apoyo); no escribir «según los apuntes» ni «según el material».',
    'Devuélvelas en JSON de DIACLASHOM, cada una con su "n" para que sustituya a la actual y con su "fuente" (documento y apartado del material donde está la respuesta).',
    ...indicaciones(ex.pedido),
    '',
    'PREGUNTAS ACTUALES:',
    JSON.stringify(ex.preguntas.map((q, i) => ({ n: i + 1, ...q })), null, 1),
    ...((ex.material || []).length ? ['', `MATERIAL DE CLASE (${ex.material.length} archivo${ex.material.length > 1 ? 's' : ''}):`, ...ex.material.map((a) => `\n===== ${a.nombre} =====\n${a.texto}`)] : []),
  ].join('\n');
}

// Petición para añadir más preguntas de CE de otras evaluaciones o de la del examen, sin repetir temas.
export function textoMas(ex, cantidad, ambito, tipo = 'test') {
  const m = modulo(ex.modulo);
  const ces = m.ce.filter((c) => (ambito === 'otras' ? X.deOtraEvaluacion(c, ex) : ambito === 'esta' ? !X.deOtraEvaluacion(c, ex) : true));
  const donde = ambito === 'otras' ? 'de CE de otras evaluaciones (que se han vuelto a dar)' : ambito === 'esta' ? `de CE de la ${ex.ev}.ª evaluación` : 'de cualquier CE del módulo';
  return [
    `DIACLASHOM · Más preguntas para el examen ${ex.id} (${etiqueta(m.codigo)} · ${evTexto(ex)}${ex.modelo ? ` · Modelo ${ex.modelo}` : ''})`,
    `Añade ${cantidad} pregunta${cantidad > 1 ? 's' : ''} ${tipo === 'test' ? 'tipo test (4 opciones, una sola correcta, distractores plausibles y sin dudas al corregir)' : 'de desarrollo corto con sus ideas clave'} ${donde}, según el material. No repitas temas que ya preguntan las actuales.`,
    'Redacción: no preguntar por el nombre o el número de leyes y normas (pueden aparecer como apoyo); no escribir «según los apuntes» ni «según el material».',
    'Devuélvelas en JSON de DIACLASHOM SIN "n" (así se añaden), cada una con RA, CE, nivel y "fuente" (documento y apartado del material donde está la respuesta).',
    ...indicaciones(ex.pedido),
    '',
    'CE entre los que elegir (código, RA, UT, evaluación e instrumento):',
    ...ces.map((c) => `- ${c.codigo} (${c.ra}, ${c.ut}, ${X.evaluacionTexto(c.ev)}, ${c.instrumento}): ${c.texto}`),
    '',
    'PREGUNTAS QUE YA TIENE EL EXAMEN (no repetir el tema):',
    ...ex.preguntas.map((q, i) => `${i + 1}. [${q.ce}] ${q.enunciado}`),
    ...((ex.material || []).length ? ['', `MATERIAL DE CLASE (${ex.material.length} archivo${ex.material.length > 1 ? 's' : ''}):`, ...ex.material.map((a) => `\n===== ${a.nombre} =====\n${a.texto}`)] : []),
  ].join('\n');
}

// Aviso al principio del examen: cuántas preguntas y CE son de otras evaluaciones, para ajustarlas antes de imprimir.
function avisoOtrasEv(ex, cob) {
  if (!ex.preguntas.length || ex.clase === 'final' || ex.clase === 'extraordinaria') return '';
  const o = cob.otrasEv;
  const N = ex.preguntas.length;
  const cab = o.ces.length
    ? `<strong>${o.ces.length} CE de otras evaluaciones</strong> en ${o.preguntas.length} de ${N} preguntas (${Math.round((o.preguntas.length / N) * 100)} %): ${o.ces.map((c) => `${esc(c.codigo)} (${c.ev}.ª)`).join(', ')}. Cuentan en la nota del examen como las demás.`
    : `Todas las preguntas son de CE de la ${esc(String(ex.ev))}.ª evaluación.`;
  return `
    <div class="tarjeta" id="aviso-otras">
      <p style="margin:0 0 6px">${cab}</p>
      <details ${o.ces.length ? 'open' : ''}><summary class="sub">Ajustar antes de imprimir</summary>
        ${o.preguntas.length ? `<ul class="lista-ce">${o.preguntas.map((q) => `<li><strong>${q.n}</strong> · CE ${esc(q.ce)} (${q.ev}.ª ev.) · ${esc((ex.preguntas[q.n - 1].enunciado || '').slice(0, 90))}${(ex.preguntas[q.n - 1].enunciado || '').length > 90 ? '…' : ''} <button type="button" class="enlace" data-quitar-otra="${q.n}">Quitar</button></li>`).join('')}</ul>` : ''}
        <div class="rejilla-2" style="margin-top:6px">
          <label class="campo"><span>Pedir más preguntas</span><input type="number" min="1" max="40" id="mas-n" value="5"></label>
          <label class="campo"><span>De</span><select id="mas-ambito"><option value="otras">CE de otras evaluaciones</option><option value="esta">CE de la ${esc(String(ex.ev))}.ª evaluación</option></select></label>
        </div>
        <label class="campo"><span>Tipo</span><select id="mas-tipo"><option value="test">Test</option><option value="desarrollo">Desarrollo</option></select></label>
        <div class="botones dos">
          <button class="boton secundario" type="button" id="b-mas">Copiar la petición</button>
          <button class="boton secundario" type="button" id="b-mas-archivo">Guardar como archivo</button>
        </div>
        <p class="ayuda" id="a-mas" style="margin:6px 0 0">Lo que te devuelva Claude lo cargas en el apartado 2 con «Añadir o cambiar»: se añaden al examen.</p>
      </details>
    </div>`;
}

// Calificación compartida por el examen original y sus modelos B, C…
function calificacionDeFamilia(ex) {
  const raizId = ex.modeloDe || ex.id;
  const ids = new Set([raizId, ...D.porTipo('examen').filter((x) => x.modeloDe === raizId).map((x) => x.id)]);
  return D.porTipo('calificacion').find((c) => c.examen && ids.has(c.examen));
}

async function crearModelo(ex) {
  const raizId = ex.modeloDe || ex.id;
  const familia = D.porTipo('examen').filter((x) => x.id === raizId || x.modeloDe === raizId);
  const letra = X.siguienteLetra(familia.map((x) => x.modelo).filter(Boolean));
  // Cada pregunta lleva un identificador común en todos los modelos: así una revisión (anular, cambiar la
  // respuesta) se aplica sola a la misma pregunta en el resto de modelos.
  if ((ex.preguntas || []).some((q) => !q.uid)) { (ex.preguntas || []).forEach((q) => { q.uid = q.uid || crypto.randomUUID(); }); await D.guardar(ex); }
  const copia = JSON.parse(JSON.stringify(ex));
  for (const k of ['id', 'creado', 'mod']) delete copia[k];
  Object.assign(copia, { modeloDe: raizId, modelo: letra, preguntas: X.prepararModelo(ex.preguntas || []) });
  const [nuevo] = await D.guardar(copia);
  return nuevo;
}

// Para verla en pantalla: sin el material entero.
function recorte(t) {
  const i = t.indexOf('MATERIAL DE CLASE (');
  return i < 0 ? t : `${t.slice(0, i)}MATERIAL DE CLASE: ${t.length - i > 1000 ? `${Math.round((t.length - i) / 1000)} mil caracteres` : ''} (va completo al copiar o guardar)`;
}

// ---------- Ficha del examen ----------

export function vistaExamen(id, q = {}) {
  const ex = D.obtener(id);
  if (!ex || ex.tipo !== 'examen') return marco('Examen', '<p class="vacio">No encontrado.</p>', { volver: '#/examenes', pestana: 'notas' });
  ex.preguntas = ex.preguntas || [];
  ex.pedido = ex.pedido || {};
  const m = modulo(ex.modulo);
  const cob = X.cobertura(m, ex);
  const pt = X.puntuacion(ex);
  const abierta = Number(q.p || 0);

  marco(ex.titulo || 'Examen', `
    <div class="tarjeta">
      <div class="sub">${esc(etiqueta(m.codigo))} · ${esc(grupo(m.grupo)?.nombre || '')} · ${esc(X.TIPOS_EXAMEN[ex.clase])} · ${esc(evTexto(ex))}</div>
      <div class="resumen-examen">
        <span><strong>${ex.preguntas.length}</strong> preguntas</span>
        <span><strong>${pt.nTest}</strong> test · <strong>${pt.nDes}</strong> desarrollo</span>
        <span><strong>${cob.usados.length}</strong> CE preguntados</span>
        <span>Total <strong>${num(pt.total)}</strong> puntos</span>
      </div>
    </div>

    ${avisoOtrasEv(ex, cob)}

    <details class="tarjeta plegable" ${ex.preguntas.length ? '' : 'open'}>
      <summary>Datos del examen</summary>
      <form class="formulario" id="f-datos" autocomplete="off">
        <label class="campo"><span>Título (primera línea de la portada)</span><input name="titulo" value="${esc(ex.titulo || '')}"></label>
        <label class="campo"><span>Fecha</span><input type="date" name="fecha" value="${esc(ex.fecha || '')}"></label>
        <div class="rejilla-2">
          <label class="campo"><span>Cada error del test</span><select name="penaliza">${[[3, 'Resta 1/3'], [4, 'Resta 1/4'], [0, 'No resta']].map(([v, t]) => `<option value="${v}" ${Number(ex.penaliza ?? 3) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        </div>
      </form>
    </details>

    <details class="tarjeta plegable" id="d-ces">
      <summary>CE que evalúa · ${X.cesAMano(ex) ? `${cob.objetivo.length} (elegidos a mano)` : 'los elige Claude según el material'}</summary>
      <p class="ayuda" style="margin:6px 0">Si no marcas ninguno, Claude elige los CE según el material, sean de la evaluación que sean. Marca solo si quieres limitarlos. Todas las preguntas cuentan en la nota del examen; los CE de otras evaluaciones salen avisados arriba y, en el Word, con su evaluación.</p>
      <div class="ces-examen">${[...new Set(m.ce.map((c) => c.ev))].map((evN) => `
        <p class="sub" style="margin:8px 0 4px"><strong>${evN}.ª evaluación</strong></p>
        ${m.ce.filter((c) => c.ev === evN).map((c) => `<label class="ce-fila"><input type="checkbox" data-ceobj="${esc(c.codigo)}" ${X.cesAMano(ex) && ex.cesObjetivo.includes(c.codigo) ? 'checked' : ''}> <span><strong>${esc(c.codigo)}</strong> <small class="instr instr-${esc(c.instrumento)}">${esc(c.instrumento)}</small> ${esc(c.texto)}</span></label>`).join('')}`).join('')}
      </div>
      ${X.cesAMano(ex) ? '<button class="boton secundario" type="button" id="b-ce-defecto">Quitar las marcas (que los elija Claude)</button>' : ''}
    </details>

    <h2>1 · Material y preguntas</h2>
    <div class="tarjeta formulario">
      <div class="campo"><span>Material de clase (Word .docx o PDF)</span>
        ${(ex.material || []).length ? `<ul class="lista material">${ex.material.map((a, k) => `<li><span class="crece">${esc(a.nombre)}<span class="sub">${a.paginas ? `${a.paginas} págs. · ` : ''}${Math.round(a.caracteres / 1000)} mil caracteres</span></span><label class="n-mat" title="Cuántas preguntas quieres de este archivo (vacío = las que salgan)"><input type="number" min="0" max="120" inputmode="numeric" data-n-mat="${k}" value="${esc(a.preguntas ?? '')}" placeholder="–" aria-label="Preguntas de ${esc(a.nombre)}"><small>preg.</small></label><button type="button" class="enlace" data-quitar-mat="${k}">Quitar</button></li>`).join('')}</ul>
          <p class="ayuda" id="a-reparto" style="margin:0 0 6px">${textoReparto(ex)}</p>` : '<p class="ayuda" style="margin:0 0 6px">Elige los temas que entran del material de clase o añade archivos. La app saca el texto aquí mismo y lo mete en la petición.</p>'}
        ${(() => {
          const disp = Docs.documentos('material').filter((d) => d.modulo === ex.modulo).sort((a, b) => (Number(a.ev) === Number(ex.ev) ? 0 : 1) - (Number(b.ev) === Number(ex.ev) ? 0 : 1) || (Number(a.ev) || 0) - (Number(b.ev) || 0));
          const usados = new Set((ex.material || []).map((a) => a.doc).filter(Boolean));
          return `<details class="material-clase" ${disp.length && !usados.size ? 'open' : ''}><summary>Del material de clase de ${esc(etiqueta(ex.modulo))} (${disp.length})</summary>
            ${disp.length ? disp.map((d) => `<label class="campo-check"><input type="checkbox" data-doc-mat="${esc(d.id)}" ${usados.has(d.id) ? 'checked' : ''}> ${esc(d.nombre)} <span class="sub">${d.ev ? `${d.ev}.ª ev.` : ''}${d.texto ? '' : ' · sin texto'}</span></label>`).join('') : '<p class="ayuda" style="margin:4px 0">Todavía no hay material guardado de este módulo.</p>'}
            <p class="ayuda" style="margin:4px 0"><a class="enlace" href="#/material/${esc(ex.modulo)}?ev=${esc(ex.ev || 1)}">Ir al material de clase</a></p></details>`;
        })()}
        <label class="boton secundario archivo">Añadir archivos<input type="file" id="i-material" accept=".docx,.pdf,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" multiple hidden></label>
        <p class="ayuda" id="a-material" style="margin:6px 0 0">Los archivos que añadas aquí se guardan también, cifrados, en el material de clase de ${esc(etiqueta(ex.modulo))}${ex.ev ? ` (${esc(ex.ev)}.ª ev.)` : ''}.</p>
      </div>
      <div class="rejilla-2">
        <label class="campo"><span>Nº de tipo test</span><input type="number" min="0" max="120" data-pedido="test" value="${esc(ex.pedido.test ?? 20)}"></label>
        <label class="campo"><span>Nº de desarrollo</span><input type="number" min="0" max="20" data-pedido="desarrollo" value="${esc(ex.pedido.desarrollo ?? 3)}"></label>
      </div>
      <div class="rejilla-2" id="valores" ${Number(ex.pedido.desarrollo ?? 3) && Number(ex.pedido.test ?? 20) ? '' : 'hidden'}>
        <label class="campo"><span>Puntos del test</span><input type="number" min="0" max="10" step="0.25" data-valor="puntosTest" value="${esc(ex.puntosTest ?? 6)}"></label>
        <label class="campo"><span>Puntos del desarrollo</span><input type="number" min="0" max="10" step="0.25" data-valor="puntosDesarrollo" value="${esc(ex.puntosDesarrollo ?? Math.max(0, 10 - Number(ex.puntosTest ?? 6)))}"></label>
      </div>
      <p class="ayuda" id="a-valores" style="margin:0 0 6px">${Number(ex.pedido.desarrollo ?? 3) ? (Number(ex.pedido.test ?? 20) ? 'El desarrollo se reparte a partes iguales entre sus preguntas, salvo que pongas otros puntos en una.' : '') : 'Solo test: se corrige sobre 10 con la fórmula (A − E/3) × 10 / nº de preguntas.'}</p>
      <label class="campo"><span>Nivel</span><select data-pedido="nivel">${['medio', 'medio-alto', 'alto'].map((n) => `<option ${(ex.pedido.nivel || 'medio-alto') === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="campo"><span>Cómo quiero las preguntas (opcional)</span><textarea data-pedido="notas" rows="4" placeholder="Ej.: casos prácticos de granja; 15 preguntas del apartado 3.2 de la UT1; que pregunten el porqué, no solo datos">${esc(ex.pedido.notas || '')}</textarea></label>
      <label class="campo"><span>Cómo NO quiero las preguntas (opcional)</span><textarea data-pedido="evitar" rows="3" placeholder="Ej.: nada de fechas ni porcentajes exactos; sin «todas son correctas»; no preguntar la historia de la técnica">${esc(ex.pedido.evitar || '')}</textarea></label>
      <div class="botones dos">
        <button class="boton" type="button" id="b-pedir">Copiar la petición</button>
        <button class="boton secundario" type="button" id="b-pedir-archivo">Guardar como archivo</button>
      </div>
      <p class="ayuda" id="a-pedir" style="margin:6px 0 0">Pégala en el chat del proyecto DIACLASHOM o adjunta el archivo. ${(ex.material || []).length ? 'Lleva dentro el texto del material.' : 'Sin material añadido, usaré el que tengas subido al proyecto.'}</p>
      <details><summary class="sub">Ver la petición</summary><pre class="peticion" id="t-pedir">${esc(recorte(textoPeticion(ex)))}</pre></details>
    </div>

    <h2>2 · Pegar lo que te dé Claude</h2>
    <div class="tarjeta formulario">
      <textarea id="t-importar" rows="4" placeholder="Pega aquí el bloque entero que te he dado"></textarea>
      <label class="boton secundario archivo">O cargar el archivo (.json)<input type="file" id="i-importar" hidden></label>
      <div class="botones dos">
        <button class="boton" type="button" data-importar="${ex.preguntas.length ? 'añadir' : 'todo'}">${ex.preguntas.length ? 'Añadir o cambiar' : 'Importar'}</button>
        ${ex.preguntas.length ? '<button class="boton secundario" type="button" data-importar="todo">Sustituir todas</button>' : ''}
      </div>
      <p class="ayuda" id="a-importar" style="margin:6px 0 0">${ex.preguntas.length ? '«Añadir o cambiar»: las preguntas que traigan número sustituyen a esa; las demás se añaden.' : ''}</p>
    </div>

    <h2>3 · Preguntas · ${ex.preguntas.length}</h2>
    ${pt.nTest ? `<div class="tarjeta">
      <p class="sub" style="margin:0 0 4px">Respuestas correctas del test, en orden:</p>
      <p class="secuencia">${ex.preguntas.filter((q) => q.tipo === 'test').map((q) => (q.anulada ? '<s title="anulada">✕</s>' : esc(X.letrasValidas(q)))).join(' ')}</p>
      <button class="boton secundario" type="button" id="b-barajar">Recolocar respuestas al azar</button>
      <p class="ayuda" style="margin:6px 0 0">Al importar ya se recolocan solas: sin tres iguales seguidas, sin escaleras (A-B-C) y con las cuatro letras repartidas. «Todas/ninguna de las anteriores» se quedan en su sitio.</p>
    </div>` : ''}
    ${(() => {
      const sin = ex.preguntas.filter((q) => !q.fuente).length;
      if (!ex.preguntas.length) return '';
      return `<div class="tarjeta">
        <p class="sub" style="margin:0 0 4px">Fuentes para reclamaciones: ${sin ? `<strong>${sin} de ${ex.preguntas.length} preguntas sin fuente</strong>` : `las ${ex.preguntas.length} preguntas tienen fuente ✓`}</p>
        <p class="ayuda" style="margin:0 0 8px">La fuente dice en qué documento y apartado del material está la respuesta. Sale en la app y en el Word corregido, nunca en el PDF de los alumnos.</p>
        ${sin ? `<div class="botones dos">
          <button class="boton secundario" type="button" id="b-fuentes">Copiar petición de fuentes</button>
          <button class="boton secundario" type="button" id="b-fuentes-archivo">Guardar como archivo</button>
        </div>
        <p class="ayuda" id="a-fuentes" style="margin:6px 0 0">Pásamela en el chat y carga lo que te devuelva en el apartado 2 con «Añadir o cambiar».</p>` : ''}
      </div>`;
    })()}
    ${ex.preguntas.length ? ex.preguntas.map((p, i) => tarjetaPregunta(ex, m, p, i, pt, abierta === i + 1)).join('') : '<p class="vacio">Aún no hay preguntas.</p>'}
    ${pt.nDes ? `<div class="botones" style="margin-top:8px"><button class="boton secundario" type="button" id="b-quitar-des">Quitar las ${pt.nDes} de desarrollo (dejar solo test)</button></div>` : ''}
    <p class="estado-guardado" id="guardado">Se guarda solo.</p>

    <h2>4 · Informe de RA y CE</h2>
    <div class="tarjeta">${informeHTML(cob, ex)}</div>

    <h2>Modelos para quien no hizo el examen</h2>
    <div class="tarjeta">
      ${(() => {
        const raizId = ex.modeloDe || ex.id;
        const familia = D.porTipo('examen').filter((x) => (x.id === raizId || x.modeloDe === raizId) && x.id !== ex.id);
        return familia.length ? `<p class="sub" style="margin:0 0 8px">Otros modelos: ${familia.map((x) => `<a href="#/examen/${esc(x.id)}">${x.modelo ? `Modelo ${esc(x.modelo)}` : 'Original (A)'}</a>`).join(' · ')}</p>` : '';
      })()}
      ${ex.modelo ? `
        <p class="ayuda" style="margin:0 0 8px">Este es el <strong>modelo ${esc(ex.modelo)}</strong>: ya tiene otro orden de preguntas y otras letras correctas. Para que además cambie la redacción, pídeme que lo reformule entero, o usa «Reformular» en cada pregunta.</p>
        <div class="botones dos">
          <button class="boton" type="button" id="b-modelo-pedir">Copiar petición de reformular</button>
          <button class="boton secundario" type="button" id="b-modelo-archivo">Guardar como archivo</button>
        </div>
        <p class="ayuda" id="a-modelo" style="margin:6px 0 0">Lo que te devuelva lo pegas en el apartado 2 con «Añadir o cambiar»: cada pregunta sustituye a la suya.</p>`
      : '<p class="ayuda" style="margin:0 0 8px">Hace una copia con la misma estructura, material y CE, con otro orden de preguntas y otras letras correctas, y «MODELO B» en la portada.</p>'}
      <button class="boton ${ex.modelo ? 'secundario' : ''}" type="button" id="b-modelo" ${ex.preguntas.length ? '' : 'disabled'}>Crear otro modelo</button>
    </div>

    <h2>5 · Descargar</h2>
    <div class="tarjeta botones">
      <button class="boton" type="button" id="b-word" ${ex.preguntas.length ? '' : 'disabled'}>Word corregido (soluciones e informe)</button>
      <button class="boton secundario" type="button" id="b-pdf" ${ex.preguntas.length ? '' : 'disabled'}>PDF para imprimir (sin soluciones)</button>
      <p class="ayuda" style="margin:0">El PDF se hace con «Imprimir»: en el cuadro que sale elige «Guardar como PDF».</p>
      <a class="boton secundario" href="#/correccion/${esc(ex.modeloDe || ex.id)}">Corregir tablillas (fotos de las portadas)</a>
      <button class="boton secundario" type="button" id="b-calif" ${cob.cesNota.length ? '' : 'disabled'}>${calificacionDeFamilia(ex) ? 'Abrir la calificación (PE) del examen' : 'Crear la calificación (PE) con sus CE'}</button>
      ${ex.modelo || D.porTipo('examen').some((x) => x.modeloDe === ex.id) ? '<p class="ayuda" style="margin:0">El original y sus modelos comparten una sola calificación: pon ahí la nota de cada alumno, haya hecho el modelo que haya hecho.</p>' : ''}
    </div>
    <div class="botones" style="margin-top:20px"><button class="boton peligro" type="button" id="b-borrar">Borrar este examen</button></div>
  `, { volver: '#/examenes', pestana: 'notas', editable: true });

  const aviso = $('#guardado');
  const guardar = diferido(async () => { aviso.textContent = 'Guardando…'; await D.guardar(ex); aviso.textContent = 'Guardado.'; }, 600);
  const repintar = (extra = {}) => { guardar.ya(); vistaExamen(id, extra); };

  // Datos
  $('#f-datos').addEventListener('input', (e) => {
    const t = e.target;
    if (t.name === 'penaliza') ex[t.name] = Number(t.value);
    else ex[t.name] = t.value;
    guardar();
  });
  $('#f-datos').addEventListener('change', (e) => { if (['penaliza', 'fecha', 'titulo'].includes(e.target.name)) repintar(); });

  // CE objetivo
  // Marcar CE no redibuja la pantalla (en el móvil el toque caía sobre la lista nueva y desmarcaba la casilla).
  // Se guarda al momento y la pantalla se actualiza al cerrar la lista.
  let cesCambiados = false;
  const marcarCes = () => {
    ex.cesObjetivo = $$('[data-ceobj]').filter((x) => x.checked).map((x) => x.dataset.ceobj);
    if (!ex.cesObjetivo.length) delete ex.cesObjetivo;
    cesCambiados = true;
    const n = ex.cesObjetivo?.length || 0;
    $('#d-ces > summary').textContent = `CE que evalúa · ${n ? `${n} (elegidos a mano)` : 'los elige Claude según el material'} · ciérrala para actualizar el examen`;
    guardar();
  };
  $$('[data-ceobj]').forEach((c) => c.addEventListener('change', marcarCes));
  $('#d-ces').addEventListener('toggle', () => { if (!$('#d-ces').open && cesCambiados) repintar(); });
  $('#b-ce-defecto')?.addEventListener('click', () => {
    $$('[data-ceobj]').forEach((x) => { x.checked = false; });
    delete ex.cesObjetivo;
    cesCambiados = true;
    $('#b-ce-defecto').remove();
    $('#d-ces > summary').textContent = 'CE que evalúa · los elige Claude según el material · ciérrala para actualizar el examen';
    guardar();
  });

  // Petición
  $$('[data-pedido]').forEach((inp) => inp.addEventListener('input', () => {
    const k = inp.dataset.pedido;
    ex.pedido[k] = inp.type === 'number' ? Number(inp.value) : inp.value;
    if ($('#a-reparto')) $('#a-reparto').innerHTML = textoReparto(ex);
    $('#t-pedir').textContent = recorte(textoPeticion(ex));
    guardar();
  }));
  $$('[data-n-mat]').forEach((inp) => inp.addEventListener('input', () => {
    const a = ex.material[Number(inp.dataset.nMat)];
    const v = parseInt(inp.value, 10);
    if (v > 0) a.preguntas = v; else delete a.preguntas;
    $('#a-reparto').innerHTML = textoReparto(ex);
    $('#t-pedir').textContent = recorte(textoPeticion(ex));
    guardar();
  }));
  $$('[data-valor]').forEach((inp) => inp.addEventListener('input', () => {
    ex[inp.dataset.valor] = Number(inp.value);
    $('#t-pedir').textContent = recorte(textoPeticion(ex));
    guardar();
  }));
  // Mostrar u ocultar los valores de cada parte sin repintar (no se pierde lo pegado en el apartado 2)
  const ajustarValores = () => {
    const nT = Number(ex.pedido.test ?? 20);
    const nD = Number(ex.pedido.desarrollo ?? 3);
    $('#valores').hidden = !(nT && nD);
    $('#a-valores').textContent = nD ? (nT ? 'El desarrollo se reparte a partes iguales entre sus preguntas, salvo que pongas otros puntos en una.' : '') : 'Solo test: se corrige sobre 10 con la fórmula (A − E/3) × 10 / nº de preguntas.';
  };
  $$('[data-pedido="test"],[data-pedido="desarrollo"]').forEach((inp) => inp.addEventListener('input', ajustarValores));
  $('#b-pedir').addEventListener('click', () => copiar(textoPeticion(ex), $('#a-pedir')));
  $('#b-pedir-archivo').addEventListener('click', () => descargar(new Blob([textoPeticion(ex)], { type: 'text/plain;charset=utf-8' }), `Petición - ${nombreArchivo(ex)}.txt`));
  $('#i-material').addEventListener('change', async (e) => {
    const av = $('#a-material');
    const archivos = [...e.target.files];
    ex.material = ex.material || [];
    const fallos = [];
    for (const [k, f] of archivos.entries()) {
      av.textContent = `Leyendo ${f.name} (${k + 1} de ${archivos.length})…`;
      try {
        await extraerTexto(f); // comprueba que tiene texto suficiente para la petición
        const { creados } = await Docs.añadirArchivos([f], { carpeta: 'material', modulo: ex.modulo, ev: Number(ex.ev) || 1 });
        await guardar.ya();
        await Docs.enlazar(creados[0], ex);
      } catch (err) { fallos.push(err.message); }
    }
    repintar();
    if (fallos.length) $('#a-material').innerHTML = `<span class="vencido">${fallos.map(esc).join('<br>')}</span>`;
  });
  $$('[data-doc-mat]').forEach((c) => c.addEventListener('change', async () => {
    const d = D.obtener(c.dataset.docMat);
    if (c.checked && !d.texto && !confirm('Este archivo no tiene texto (foto o PDF escaneado): no entrará en la petición, tendrás que adjuntarlo en el chat. ¿Marcarlo igualmente?')) { c.checked = false; return; }
    await guardar.ya();
    if (c.checked) await Docs.enlazar(d, ex); else await Docs.desenlazar(d, ex);
    repintar();
  }));
  $$('[data-quitar-mat]').forEach((b) => b.addEventListener('click', async () => {
    const [a] = ex.material.splice(Number(b.dataset.quitarMat), 1);
    const d = a?.doc && D.obtener(a.doc);
    if (d) { d.examenes = (d.examenes || []).filter((x) => x !== ex.id); await D.guardar(d); }
    repintar();
  }));

  // Importar
  $('#i-importar').addEventListener('change', async (e) => {
    // Sin filtro de tipo: en muchos Android los .json descargados salen en gris en el selector. El contenido se comprueba al importar.
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      const texto = await f.text();
      if (!texto.includes('diaclashom')) throw new Error(`«${f.name}» no parece un archivo de preguntas de DIACLASHOM.`);
      $('#t-importar').value = texto;
      $('#a-importar').textContent = `Cargado «${f.name}». Pulsa ${ex.preguntas.length ? '«Añadir o cambiar» o «Sustituir todas»' : '«Importar»'}.`;
    } catch (err) {
      $('#a-importar').innerHTML = `<span class="vencido">${esc(err.message)}</span>`;
    }
  });
  $$('[data-importar]').forEach((b) => b.addEventListener('click', () => {
    const av = $('#a-importar');
    try {
      const imp = X.leerImportacion($('#t-importar').value);
      if (imp.examen && imp.examen !== ex.id && !confirm('Estas preguntas se pidieron para otro examen. ¿Importarlas en este?')) return;
      if (Array.isArray(imp.fuentes) && !Array.isArray(imp.preguntas)) {
        const r = X.aplicarFuentes(ex, imp.fuentes);
        ex.preguntas = r.preguntas;
        repintar();
        $('#a-importar').innerHTML = `Hecho: fuente puesta en ${r.puestas} pregunta${r.puestas === 1 ? '' : 's'}.`
          + (r.sinEncontrar.length ? ` <span class="vencido">No he encontrado ${r.sinEncontrar.length === 1 ? 'esta' : 'estas'}: ${r.sinEncontrar.map((x) => esc(String(x))).join(', ')}.</span>` : '');
        return;
      }
      if (b.dataset.importar === 'todo' && ex.preguntas.length && !confirm(`¿Sustituir las ${ex.preguntas.length} preguntas actuales por las nuevas?`)) return;
      const r = X.aplicarImportacion(ex, imp, m, b.dataset.importar);
      ex.preguntas = r.preguntas;
      repintar();
      $('#a-importar').textContent = `Hecho: ${r.nuevas} pregunta${r.nuevas === 1 ? '' : 's'} nueva${r.nuevas === 1 ? '' : 's'}${r.cambiadas ? ` y ${r.cambiadas} sustituida${r.cambiadas > 1 ? 's' : ''}` : ''}.`;
    } catch (e) {
      av.innerHTML = `<span class="vencido">${esc(e.message).replace(/\n/g, '<br>')}</span>`;
    }
  }));

  // Preguntas
  $('#b-quitar-des')?.addEventListener('click', () => {
    if (!confirm(`¿Quitar las ${pt.nDes} preguntas de desarrollo? El examen quedará solo de test y se corregirá sobre 10 con la fórmula.`)) return;
    ex.preguntas = ex.preguntas.filter((q) => q.tipo !== 'desarrollo');
    ex.pedido.desarrollo = 0;
    repintar();
  });
  $('#b-barajar')?.addEventListener('click', () => {
    if (!confirm('¿Recolocar las opciones de todas las preguntas tipo test? Cada correcta sigue siendo la misma respuesta, solo cambia de letra.')) return;
    ex.preguntas = X.barajarRespuestas(ex.preguntas);
    repintar();
  });
  enlazarPreguntas(ex, m, guardar, repintar);

  // Aviso de CE de otras evaluaciones: quitar preguntas o pedir más
  $$('[data-quitar-otra]').forEach((b) => b.addEventListener('click', () => {
    const n = Number(b.dataset.quitarOtra);
    if (!confirm(`¿Quitar la pregunta ${n}?`)) return;
    ex.preguntas.splice(n - 1, 1);
    repintar();
  }));
  const pedirMas = () => textoMas(ex, Math.max(1, Number($('#mas-n').value) || 1), $('#mas-ambito').value, $('#mas-tipo').value);
  $('#b-mas')?.addEventListener('click', () => copiar(pedirMas(), $('#a-mas')));
  $('#b-mas-archivo')?.addEventListener('click', () => descargar(new Blob([pedirMas()], { type: 'text/plain;charset=utf-8' }), `Más preguntas - ${nombreArchivo(ex)}.txt`));

  // Descargas
  $('#b-word').addEventListener('click', () => {
    const blob = word(ex, ctxDe(ex), { soluciones: true, informe: true });
    descargar(blob, `${nombreArchivo(ex)} - CORREGIDO.docx`);
  });
  $('#b-pdf').addEventListener('click', () => imprimir(ex));
  $('#b-fuentes')?.addEventListener('click', () => copiar(textoFuentes(ex), $('#a-fuentes')));
  $('#b-fuentes-archivo')?.addEventListener('click', () => descargar(new Blob([textoFuentes(ex)], { type: 'text/plain;charset=utf-8' }), `Fuentes - ${nombreArchivo(ex)}.txt`));
  $('#b-modelo').addEventListener('click', async () => {
    guardar.ya();
    const nuevo = await crearModelo(ex);
    ir(`#/examen/${nuevo.id}`);
  });
  $('#b-modelo-pedir')?.addEventListener('click', () => copiar(textoModelo(ex), $('#a-modelo')));
  $('#b-modelo-archivo')?.addEventListener('click', () => descargar(new Blob([textoModelo(ex)], { type: 'text/plain;charset=utf-8' }), `Modelo ${ex.modelo} - ${nombreArchivo(ex)}.txt`));
  $('#b-calif').addEventListener('click', async () => {
    // La nota del examen (todas sus preguntas) va igual a cada CE de prueba escrita de la evaluación del examen.
    const ces = cob.cesNota.map((c) => c.codigo);
    const existente = calificacionDeFamilia(ex);
    if (existente) {
      // Si este modelo cubre algún CE que la calificación aún no tiene, se añade
      const faltan = ces.filter((c) => !(existente.ces || []).includes(c));
      if (faltan.length) {
        existente.ces = [...(existente.ces || []), ...faltan];
        if (existente.notaUnica) for (const fl of Object.values(existente.filas || {})) if (fl.examen != null) for (const x of faltan) (fl.notas = fl.notas || {})[x] = fl.examen;
        await D.guardar(existente);
      }
      ir(`#/calificacion/${existente.id}`);
      return;
    }
    const [c] = await D.guardar({ tipo: 'calificacion', instrumento: 'PE', modulo: m.codigo, ces, titulo: ex.titulo, fecha: ex.fecha || hoyISO(), sesion: '', ut: '', filas: {}, examen: ex.modeloDe || ex.id, notaUnica: true });
    ir(`#/calificacion/${c.id}`);
  });
  $('#b-borrar').addEventListener('click', async () => {
    if (!confirm('¿Borrar este examen y sus preguntas?')) return;
    guardar.cancelar();
    await D.borrar(ex.id);
    ir('#/examenes');
  });
  window.addEventListener('hashchange', () => { if (D.obtener(ex.id)) guardar.ya(); }, { once: true });
}

function tarjetaPregunta(ex, m, p, i, pt, abierta) {
  const n = i + 1;
  const ces = m.ce;
  const iDes = i - pt.nTest;
  return `<details class="tarjeta pregunta-ed ${p.tipo}" data-i="${i}" ${abierta ? 'open' : ''}>
    <summary><span class="np">${n}</span><span class="crece">${esc(primeraLinea(p.enunciado, 110))}<span class="sub">${p.tipo === 'test' ? 'Test' : `Desarrollo · ${num(pt.puntosDes[iDes] ?? 0)} p.`} · ${esc(p.ra || '')} · CE ${esc(p.ce || '—')} · ${esc(X.NIVELES[p.nivel] || '')}</span></span></summary>
    <div class="formulario">
      <label class="campo"><span>Enunciado</span><textarea rows="3" data-campo="enunciado">${esc(p.enunciado)}</textarea></label>
      ${p.tipo === 'test' ? X.LETRAS.map((l, k) => `
        <label class="opcion-test ${p.correcta === k ? 'correcta' : ''}"><input type="radio" name="c${i}" data-correcta="${k}" ${p.correcta === k ? 'checked' : ''} aria-label="Correcta ${l}"><b>${l}</b><textarea rows="2" data-opcion="${k}">${esc(p.opciones[k])}</textarea></label>`).join('')
        + (p.explicacion ? `<p class="ayuda" style="margin:4px 0 0">Por qué: ${esc(p.explicacion)}</p>` : '')
    : `<label class="campo"><span>Ideas clave (una por línea)</span><textarea rows="4" data-campo="ideasClave">${esc((p.ideasClave || []).join('\n'))}</textarea></label>
        <label class="campo"><span>Puntos (vacío = reparto automático)</span><input type="number" min="0" max="10" step="0.25" data-campo="puntos" value="${esc(p.puntos ?? '')}"></label>`}
      <label class="campo"><span>Fuente (dónde está la respuesta en el material; no sale en el PDF de los alumnos)</span><input type="text" data-campo="fuente" value="${esc(p.fuente || '')}" placeholder="UT1, apartado 1.2.2 (IDTB)"></label>
      <div class="rejilla-2">
        <label class="campo"><span>CE</span><select data-campo="ce">${ces.map((c) => `<option value="${esc(c.codigo)}" ${c.codigo === p.ce ? 'selected' : ''}>${esc(c.codigo)} · ${esc(c.ra)} · ${c.ev}.ª ev. · ${esc(c.instrumento)}</option>`).join('')}</select></label>
        <label class="campo"><span>Nivel</span><select data-campo="nivel">${[1, 2, 3].map((v) => `<option value="${v}" ${p.nivel === v ? 'selected' : ''}>${X.NIVELES[v]}</option>`).join('')}</select></label>
      </div>
      <div class="botones-pregunta">
        <button type="button" class="boton pequeno secundario" data-mover="-1" ${i ? '' : 'disabled'}>↑</button>
        <button type="button" class="boton pequeno secundario" data-mover="1" ${i < ex.preguntas.length - 1 ? '' : 'disabled'}>↓</button>
        <button type="button" class="boton pequeno secundario" data-cambio="otra">Pedir otra</button>
        <button type="button" class="boton pequeno secundario" data-cambio="nivel">Subir nivel</button>
        <button type="button" class="boton pequeno secundario" data-cambio="reformular">Reformular</button>
        <button type="button" class="boton pequeno peligro" data-quitar>Quitar</button>
      </div>
      <p class="ayuda aviso-cambio" style="margin:0"></p>
    </div>
  </details>`;
}

function enlazarPreguntas(ex, m, guardar, repintar) {
  $$('.pregunta-ed').forEach((card) => {
    const i = Number(card.dataset.i);
    const p = ex.preguntas[i];
    card.querySelectorAll('[data-campo]').forEach((el) => el.addEventListener('input', () => {
      const k = el.dataset.campo;
      if (k === 'ideasClave') p.ideasClave = el.value.split('\n').map((s) => s.trim()).filter(Boolean);
      else if (k === 'puntos') { if (el.value === '') delete p.puntos; else p.puntos = Number(el.value); }
      else if (k === 'nivel') p.nivel = Number(el.value);
      else if (k === 'ce') { p.ce = el.value; p.ra = m.ce.find((c) => c.codigo === el.value)?.ra || p.ra; }
      else p[k] = el.value;
      guardar();
    }));
    card.querySelectorAll('[data-campo="ce"],[data-campo="nivel"],[data-campo="puntos"]').forEach((el) => el.addEventListener('change', () => repintar({ p: i + 1 })));
    card.querySelectorAll('[data-opcion]').forEach((el) => el.addEventListener('input', () => { p.opciones[Number(el.dataset.opcion)] = el.value; guardar(); }));
    card.querySelectorAll('[data-correcta]').forEach((el) => el.addEventListener('change', () => { p.correcta = Number(el.dataset.correcta); repintar({ p: i + 1 }); }));
    card.querySelectorAll('[data-mover]').forEach((b) => b.addEventListener('click', () => {
      const j = i + Number(b.dataset.mover);
      if (ex.preguntas[j]?.tipo !== p.tipo) { card.querySelector('.aviso-cambio').textContent = 'El test va siempre antes que las de desarrollo.'; return; }
      [ex.preguntas[i], ex.preguntas[j]] = [ex.preguntas[j], ex.preguntas[i]];
      repintar({ p: j + 1 });
    }));
    card.querySelectorAll('[data-cambio]').forEach((b) => b.addEventListener('click', () => copiar(textoCambio(ex, i + 1, b.dataset.cambio), card.querySelector('.aviso-cambio'))));
    card.querySelector('[data-quitar]').addEventListener('click', () => {
      if (!confirm(`¿Quitar la pregunta ${i + 1}?`)) return;
      ex.preguntas.splice(i, 1);
      repintar();
    });
  });
}

function informeHTML(c, ex) {
  if (!c.porPregunta.length) return `<p class="vacio" style="margin:0">Cuando haya preguntas verás aquí a qué RA y CE va cada una y de qué evaluación es cada CE.</p>`;
  const lista = (xs) => `<ul class="lista-ce">${xs.map((x) => `<li><strong>${esc(x.codigo)}</strong> (${esc(x.ra)} · ${esc(X.evaluacionTexto(x.ev))} · ${esc(x.instrumento)}) → pregunta${x.preguntas.length > 1 ? 's' : ''} ${x.preguntas.join(', ')}</li>`).join('')}</ul>`;
  const otras = c.usados.filter((x) => x.otraEv);
  const propias = c.usados.filter((x) => !x.otraEv);
  return `
    <p class="sub" style="margin:4px 0 10px">${c.usados.length} CE preguntados${otras.length ? ` · ${otras.length} de otras evaluaciones (${c.otrasEv.preguntas.length} preguntas)` : ''}${c.manual ? ` · ${c.cubiertos.length} de ${c.objetivo.length} elegidos a mano cubiertos` : ''}. Todas las preguntas cuentan en la nota del examen.</p>
    ${propias.length ? `<p class="titulo-mini ok">De ${esc(evTexto(ex))}</p>${lista(propias)}` : ''}
    ${otras.length ? `<p class="titulo-mini">De otras evaluaciones (se vuelven a dar)</p>${lista(otras)}` : ''}
    ${c.noCubiertos.length ? `<p class="titulo-mini vencido">${c.manual ? 'Elegidos a mano sin preguntas' : 'De prueba escrita de esta evaluación sin preguntas'}</p><ul class="lista-ce">${c.noCubiertos.map((x) => `<li><strong>${esc(x.codigo)}</strong> (${esc(x.ra)}) ${esc(x.texto)}</li>`).join('')}</ul>` : ''}
    ${c.fuera.length ? `<p class="titulo-mini">Fuera de lo previsto</p><ul class="lista-ce">${c.fuera.map((x) => `<li>Pregunta ${x.n}: CE ${esc(x.ce || '—')} (${esc(x.motivo)})</li>`).join('')}</ul>` : ''}
    <details><summary class="sub">Pregunta por pregunta</summary>
      <table class="tabla-informe"><tr><th>Nº</th><th>Tipo</th><th>RA</th><th>CE</th><th>Ev.</th><th>Nivel</th></tr>
      ${c.porPregunta.map((q) => `<tr><td>${q.n}</td><td>${q.tipo === 'test' ? 'Test' : 'Desarr.'}</td><td>${esc(q.ra)}</td><td>${esc(q.ce)}</td><td>${q.ev ? `${q.ev}.ª` : '—'}</td><td>${esc(X.NIVELES[q.nivel] || '')}</td></tr>`).join('')}</table>
    </details>`;
}

// ---------- Descargas ----------

function nombreArchivo(ex) {
  const m = modulo(ex.modulo);
  return `${etiqueta(m.codigo)} - ${ex.titulo || 'Examen'}${ex.modelo ? ` - Modelo ${ex.modelo}` : ''}`.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
}

function descargar(blob, nombre) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function imprimir(ex) {
  document.getElementById('imprimir')?.remove();
  const div = document.createElement('div');
  div.id = 'imprimir';
  div.innerHTML = htmlImprimir(ex, ctxDe(ex));
  document.body.appendChild(div);
  const tituloAntes = document.title;
  document.title = nombreArchivo(ex);
  document.body.classList.add('imprimiendo');
  const fin = () => { document.body.classList.remove('imprimiendo'); div.remove(); document.title = tituloAntes; window.removeEventListener('afterprint', fin); };
  window.addEventListener('afterprint', fin);
  setTimeout(() => window.print(), 50);
}
