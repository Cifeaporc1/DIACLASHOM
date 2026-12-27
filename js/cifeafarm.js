// Uso de CIFEAFARM: trae el informe de uso de cada alumno (app de las granjas) y crea una
// calificación por evaluación con la nota del apartado CIFEAFARM, que Luis ajusta a mano (sus cambios se conservan).
// La cuenta de CIFEAFARM (correo y contraseña de administrador) se guarda cifrada como un registro más («cifeafarm»).
import * as D from './datos.js';
import { CIFEAFARM_URL, CIFEAFARM_CLAVE_PUBLICA, CIFEAFARM_CE } from './config.js';
import * as U from './uso.js';
import * as N from './notas.js';
import { esc, hoyISO, modulo, modulos, grupo, alumnosDe, etiqueta, nombreHTML, evTexto } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const conf = () => D.uno('cifeafarm');
const estado = {}; // por curso: { ev, desde, hasta, filas, error }

async function leerInforme(c, desde, hasta) {
  if (!window.supabase) throw new Error('No se ha cargado la librería de Supabase.');
  const sb = window.supabase.createClient(CIFEAFARM_URL, CIFEAFARM_CLAVE_PUBLICA, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'diaclashom-cifeafarm' },
  });
  const ini = await sb.auth.signInWithPassword({ email: c.correo, password: c.contrasena });
  if (ini.error) throw new Error(/invalid/i.test(ini.error.message) ? 'El correo o la contraseña de CIFEAFARM no son correctos.' : ini.error.message);
  try {
    const { data, error } = await sb.rpc('informe_nota', { desde, hasta });
    if (error) {
      if (/informe_nota|function|schema cache/i.test(error.message || '')) throw new Error('Falta ejecutar en el Supabase de CIFEAFARM el archivo sql/31_informe_nota.sql.');
      if (/administrador/i.test(error.message || '')) throw new Error('Esa cuenta de CIFEAFARM no es la de administrador.');
      throw new Error(error.message);
    }
    return data || [];
  } finally { sb.auth.signOut().catch(() => {}); }
}

// Calendario escolar: el importado en la app o, si no hay, el incluido en datos/
let incluido = null;
async function eventosEscolares() {
  const propio = D.uno('calEscolar');
  if (propio?.eventos) return propio.eventos;
  if (!incluido) { try { const r = await fetch('datos/calendario-horarios-2026-2027.json'); incluido = r.ok ? await r.json() : {}; } catch (_) { incluido = {}; } }
  return incluido?.calendarioEscolar?.eventos || [];
}
let eventosCache = [];
// Evaluaciones con apartado CIFEAFARM propio (la 1.ª de 2026-2027 se cerró con el reparto anterior y no se toca)
const evaluacionesDe = (m) => Array.from({ length: m.evaluaciones }, (_, i) => i + 1).filter((ev) => N.conCifeafarm(m, ev));
function periodoPorDefecto(x, ev) {
  const p = U.periodoEvaluacion(eventosCache, x.grupo, ev, ev === modulo(x.modulo).evaluaciones);
  const hoy = hoyISO();
  if (!p) return { desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy };
  return { desde: p.desde, hasta: p.hasta < hoy || p.desde > hoy ? p.hasta : hoy };
}
function estadoInicial(x) {
  const evs = evaluacionesDe(modulo(x.modulo));
  const empezadas = evs.filter((ev) => { const p = U.periodoEvaluacion(eventosCache, x.grupo, ev, ev === modulo(x.modulo).evaluaciones); return p && p.desde <= hoyISO(); });
  const ev = empezadas.at(-1) || evs[0];
  return { ev, ...periodoPorDefecto(x, ev) };
}
const objetivoDe = (x, ev) => ({ ...U.OBJETIVO, ...(conf()?.objetivos?.[x.grupo]?.[ev] || {}) });
const calificacionDe = (x, ev) => D.porTipo('calificacion').find((k) => k.instrumento === 'USO' && k.modulo === x.modulo && Number(k.ev) === Number(ev));
const coma = (v) => String(Math.round(v * 10) / 10).replace('.', ',');

export async function vistaCifeafarm(mensaje) {
  if (!eventosCache.length) eventosCache = await eventosEscolares();
  const c = conf();
  const tarjetaCE = (x) => {
    const m = modulo(x.modulo); const ce = m?.ce.find((y) => y.codigo === x.ce);
    if (!m || !ce) return '';
    const st = (estado[x.curso] = estado[x.curso] || estadoInicial(x));
    const comunes = N.modulosComunes(x.modulo, modulos());
    const objetivo = objetivoDe(x, st.ev);
    const rango = { desde: st.desde, hasta: st.hasta };
    const meta = st.desde && st.hasta && st.desde <= st.hasta ? U.meta(objetivo, st.desde, st.hasta) : null;
    const alumnos = alumnosDe(x.grupo);
    const mapa = (c?.mapa || {})[x.grupo] || {};
    const porAlias = Object.fromEntries((st.filas || []).map((f) => [f.alias, f]));
    const filaDe = (clave) => { const a = Object.keys(mapa).find((k) => mapa[k] === clave); return a ? porAlias[a] : null; };
    const sinPareja = (st.filas || []).filter((f) => !mapa[f.alias] || !alumnos.some((a) => a.clave === mapa[f.alias]));
    const previa = calificacionDe(x, st.ev);
    const puesta = (clave) => { const f = previa?.filas?.[clave]; const v = f?.notas?.[x.ce]; return v === undefined || v === null || v === '' ? '' : `${coma(N.aNumero(v))}${v !== f.propuesta ? '<small title="Cambiada a mano: se conserva">✎</small>' : ''}`; };
    return `<section class="tarjeta" data-curso="${x.curso}">
      <div class="titulo">${esc(grupo(x.grupo)?.nombre || x.grupo)} · ${comunes.map((y) => esc(etiqueta(y))).join(' y ')}</div>
      <div class="segmento" style="margin:8px 0">${evaluacionesDe(m).map((n) => `<button type="button" data-ev="${n}" class="${n === st.ev ? 'activo' : ''}">${evTexto(n)}</button>`).join('')}</div>
      <p class="sub" style="margin:4px 0 10px">Apartado CIFEAFARM (10 %) de la ${evTexto(st.ev)} ${Number(ce.ev) === st.ev ? `En el cálculo por CE y RA cuenta como una nota más del CE ${esc(x.ce)}.` : `En el cálculo por CE y RA no entra: el CE ${esc(x.ce)} es de la ${evTexto(ce.ev)}`}</p>
      <div class="rejilla-2">
        <label class="campo"><span>Desde</span><input type="date" data-f="desde" value="${esc(st.desde)}"></label>
        <label class="campo"><span>Hasta</span><input type="date" data-f="hasta" value="${esc(st.hasta)}"></label>
        <label class="campo"><span>Días con uso por semana</span><input type="text" inputmode="numeric" data-obj="dias" value="${esc(objetivo.dias ?? '')}" ${c ? '' : 'disabled'}></label>
        <label class="campo"><span>Registros por semana</span><input type="text" inputmode="numeric" data-obj="registros" value="${esc(objetivo.registros ?? '')}" ${c ? '' : 'disabled'}></label>
      </div>
      <p class="ayuda">Es lo que hace falta cada semana, de lunes a domingo, para tener todos los puntos. Los registros de más compensan otra semana floja; los días de más, no.${meta ? ` En estas fechas (${U.diasDelRango(st.desde, st.hasta)} días) hay que reunir ${coma(meta.dias)} días y ${coma(meta.registros)} registros.` : ''} Se guarda para esta evaluación; si lo dejas vacío, vuelve a ${U.OBJETIVO.dias} y ${U.OBJETIVO.registros}.</p>
      <div class="botones"><button class="boton" type="button" data-traer ${c ? '' : 'disabled'}>Traer datos de CIFEAFARM</button></div>
      ${st.error ? `<div class="mensaje error">${esc(st.error)}</div>` : ''}
      ${st.filas ? `
        <p class="ayuda" style="margin-top:12px">Nota = días con uso (hasta 4) + registros y tareas sin corregir (hasta 6) + 0,1 por cada registro que corrige a otros (hasta 1), con tope de 10.</p>
        <div class="tabla-notas"><table><thead><tr><th>Alumno</th><th>Alias en CIFEAFARM</th><th>Días</th><th>Registros</th><th>Tareas</th><th>Le corrigen</th><th>Corrige</th><th>Cuentan<br><small>días · registros</small></th><th>Nota calculada</th>${previa ? '<th>Nota puesta</th>' : ''}</tr></thead><tbody>
          ${alumnos.map((a) => { const f = filaDe(a.clave); const p = f ? U.puntos(f, objetivo, rango) : null;
            return `<tr><th scope="row">${nombreHTML(a.clave)}</th>
              <td><select data-pareja="${esc(a.clave)}" aria-label="Alias de ${esc(a.clave)}"><option value="">—</option>${(st.filas || []).map((g) => `<option value="${esc(g.alias)}" ${mapa[g.alias] === a.clave ? 'selected' : ''}>${esc(g.alias)}</option>`).join('')}</select></td>
              <td>${f ? f.dias_uso : ''}</td><td>${f ? f.registros : ''}</td><td>${f ? f.tareas : ''}</td><td>${f ? f.registros_corregidos : ''}</td><td>${f ? f.correcciones_hechas : ''}</td><td>${p ? `${p.cuentan.dias} · ${p.cuentan.registros}` : ''}</td><td>${p ? `<strong>${coma(p.total)}</strong><br><small>${coma(p.entradas)} + ${coma(p.registros)} + ${coma(p.extra)}</small>` : '—'}</td>${previa ? `<td>${puesta(a.clave)}</td>` : ''}</tr>`; }).join('')}
        </tbody></table></div>
        ${sinPareja.length ? `<p class="mensaje aviso">Alias de CIFEAFARM sin alumno: ${sinPareja.map((f) => esc(f.alias)).join(', ')}. Elígelos en la columna «Alias en CIFEAFARM».</p>` : ''}
        <div class="botones"><button class="boton" type="button" data-crear>${previa ? 'Actualizar' : 'Guardar'} las notas de la ${evTexto(st.ev)}</button></div>
        <p class="ayuda" style="margin-top:12px">Hasta que no pulses este botón solo estás consultando: no cambia ninguna nota. Las notas que hayas cambiado a mano (✎) se conservan al actualizar.</p>` : ''}
      ${previa ? `<div class="botones"><a class="boton secundario" href="#/calificacion/${esc(previa.id)}">Abrir las notas de la ${evTexto(st.ev)} para corregirlas</a></div>` : ''}
    </section>`;
  };
  marco('Uso de CIFEAFARM', `
    ${mensaje ? `<div class="mensaje ${mensaje.tipo}">${esc(mensaje.texto)}</div>` : ''}
    <div class="tarjeta"><p class="ayuda" style="margin:0">Trae de CIFEAFARM cuánto ha trabajado cada alumno en la app de las granjas y calcula la nota del apartado CIFEAFARM de cada evaluación. Tú la revisas y la cambias. Solo se leen datos de uso, con tu cuenta de administrador de CIFEAFARM, que se guarda cifrada en DIACLASHOM.</p></div>
    <h2>Cuenta de CIFEAFARM</h2>
    <form id="f-cifea" class="formulario tarjeta" autocomplete="off">
      ${c ? `<p style="margin:0 0 8px">Conectado como <strong>${esc(c.correo)}</strong>.</p>` : ''}
      <label class="campo"><span>Correo de administrador de CIFEAFARM</span><input type="email" name="correo" value="${esc(c?.correo || '')}" required autocomplete="off"></label>
      <label class="campo"><span>Contraseña</span><input type="password" name="contrasena" ${c ? 'placeholder="(la guardada)"' : 'required'} autocomplete="new-password"></label>
      <div class="botones"><button class="boton ${c ? 'secundario' : ''}" type="submit">${c ? 'Cambiar cuenta' : 'Guardar y probar'}</button>${c ? '<button class="boton peligro" type="button" id="b-desconectar">Desconectar</button>' : ''}</div>
    </form>
    <h2>Nota de CIFEAFARM</h2>
    ${CIFEAFARM_CE.map(tarjetaCE).join('')}
  `, { volver: '#/ajustes', pestana: 'ajustes', editable: true });

  $('#f-cifea').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fd = new FormData(ev.target); const correo = String(fd.get('correo') || '').trim(); const contrasena = String(fd.get('contrasena') || '') || c?.contrasena || '';
    if (!correo || !contrasena) return vistaCifeafarm({ tipo: 'error', texto: 'Escribe el correo y la contraseña.' });
    const b = ev.target.querySelector('button[type=submit]'); b.disabled = true; b.textContent = 'Probando…';
    try {
      const filas = await leerInforme({ correo, contrasena }, hoyISO(), hoyISO());
      const r = c || { tipo: 'cifeafarm', mapa: {} }; r.correo = correo; r.contrasena = contrasena;
      await D.guardar(r);
      vistaCifeafarm({ tipo: 'info', texto: `Conectado con CIFEAFARM: ${filas.length} alumnos.` });
    } catch (e) { vistaCifeafarm({ tipo: 'error', texto: e.message }); }
  });
  $('#b-desconectar')?.addEventListener('click', async () => {
    if (!confirm('¿Desconectar CIFEAFARM? Se borra la cuenta guardada aquí. Las calificaciones ya creadas no se tocan.')) return;
    await D.borrar(c.id); vistaCifeafarm({ tipo: 'info', texto: 'Desconectado.' });
  });
  for (const caja of $$('section[data-curso]')) {
    const x = CIFEAFARM_CE.find((y) => String(y.curso) === caja.dataset.curso); const st = estado[x.curso];
    caja.querySelectorAll('[data-ev]').forEach((b) => b.addEventListener('click', () => {
      const ev = Number(b.dataset.ev);
      estado[x.curso] = { ev, ...periodoPorDefecto(x, ev) }; vistaCifeafarm();
    }));
    caja.querySelectorAll('[data-f]').forEach((i) => i.addEventListener('change', () => {
      st[i.dataset.f] = i.value; st.filas = null; st.error = null; vistaCifeafarm();
    }));
    caja.querySelectorAll('[data-obj]').forEach((i) => i.addEventListener('change', async () => {
      const r = conf(); const v = Math.round(Number(i.value));
      r.objetivos = r.objetivos || {}; const g = (r.objetivos[x.grupo] = r.objetivos[x.grupo] || {}); const o = (g[st.ev] = g[st.ev] || {});
      if (v > 0) o[i.dataset.obj] = v; else delete o[i.dataset.obj];
      await D.guardar(r); vistaCifeafarm();
    }));
    caja.querySelector('[data-traer]')?.addEventListener('click', async (ev) => {
      const b = ev.currentTarget; b.disabled = true; b.textContent = 'Leyendo CIFEAFARM…';
      try {
        if (!st.desde || !st.hasta || st.desde > st.hasta) throw new Error('Revisa las fechas.');
        const todas = await leerInforme(conf(), st.desde, st.hasta);
        st.filas = todas.filter((f) => Number(f.curso) === x.curso); st.error = null;
        // Primer emparejamiento: por orden (luego se puede cambiar a mano)
        const r = conf(); r.mapa = r.mapa || {};
        r.mapa[x.grupo] = U.emparejarPorOrden(st.filas.map((f) => f.alias), alumnosDe(x.grupo).map((a) => a.clave), r.mapa[x.grupo] || {});
        await D.guardar(r);
      } catch (e) { st.error = e.message; }
      vistaCifeafarm();
    });
    caja.querySelectorAll('[data-pareja]').forEach((s) => s.addEventListener('change', async () => {
      const r = conf(); const m = (r.mapa[x.grupo] = r.mapa[x.grupo] || {});
      for (const [a, cl] of Object.entries(m)) if (cl === s.dataset.pareja) delete m[a];
      if (s.value) m[s.value] = s.dataset.pareja;
      await D.guardar(r); vistaCifeafarm();
    }));
    caja.querySelector('[data-crear]')?.addEventListener('click', async () => {
      const objetivo = { ...objetivoDe(x, st.ev) };
      const mapa = (conf().mapa || {})[x.grupo] || {}; const porAlias = Object.fromEntries(st.filas.map((f) => [f.alias, f]));
      const nuevas = {};
      for (const a of alumnosDe(x.grupo)) {
        const alias = Object.keys(mapa).find((k) => mapa[k] === a.clave); const f = alias ? porAlias[alias] : null;
        if (!f) continue;
        nuevas[a.clave] = { propuesta: U.propuesta(f, objetivo, st), comentario: `CIFEAFARM (${alias}): ${U.resumen(f, objetivo, st)}`, uso: f };
      }
      const m = modulo(x.modulo);
      const k = calificacionDe(x, st.ev) || { tipo: 'calificacion', instrumento: 'USO', modulo: x.modulo, ces: [x.ce], ev: st.ev, sesion: '', ut: m.ce.find((y) => y.codigo === x.ce)?.ut || '' };
      const { filas, conservadas } = U.mezclarFilas(k.filas, nuevas, x.ce);
      Object.assign(k, { titulo: `Uso de CIFEAFARM · ${evTexto(st.ev)}`, fecha: st.hasta, desde: st.desde, hasta: st.hasta, objetivo, filas });
      await D.guardar(k);
      vistaCifeafarm({ tipo: 'info', texto: `Notas de CIFEAFARM de la ${evTexto(st.ev)} guardadas${conservadas.length ? '.' : ''}${conservadas.length ? ` Se han conservado ${conservadas.length} que habías cambiado a mano.` : ''}` });
    });
  }
}
