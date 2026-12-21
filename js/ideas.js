// Ideas: cosas para hacer en un futuro próximo, como post-it rosas en Hoy y en Diario. Se guardan cifradas como
// cualquier registro (tipo 'idea'). Se pueden escribir o dictar con el micrófono del teclado.
import * as D from './datos.js';
import { esc, fechaCorta, ir } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

export const ideas = () => D.porTipo('idea').sort((a, b) => (b.creado || '').localeCompare(a.creado || ''));
export const ideasPendientes = () => ideas().filter((i) => !i.hecha);

let verHechas = false;

function postit(i, volver) {
  return `<div class="postit ${i.hecha ? 'hecha' : ''}">
    <a class="postit-texto" href="#/idea/${esc(i.id)}?volver=${esc(volver)}">${esc(i.texto)}</a>
    <div class="postit-pie">
      <span>${esc(fechaCorta((i.creado || '').slice(0, 10)))}${i.hecha && i.hechaEl ? ` · hecha el ${esc(fechaCorta(i.hechaEl))}` : ''}</span>
      <button type="button" class="postit-check" data-hecha="${esc(i.id)}" aria-label="${i.hecha ? 'Volver a pendiente' : 'Marcar como hecha'}" title="${i.hecha ? 'Volver a pendiente' : 'Marcar como hecha'}">${i.hecha ? '↺' : '✓'}</button>
    </div>
  </div>`;
}

// Bloque de ideas para Hoy (solo pendientes) y Diario (pendientes y, si se quiere, las hechas).
export function ideasHTML(volver, { conHechas = false } = {}) {
  const pend = ideasPendientes();
  const hechas = ideas().filter((i) => i.hecha);
  const lista = conHechas && verHechas ? [...pend, ...hechas] : pend;
  return `<h2>Ideas${pend.length ? ` · ${pend.length}` : ''}</h2>
    <div class="postits">
      <a class="postit nueva" href="#/idea/nueva?volver=${esc(volver)}"><span class="postit-mas">+</span><span>Nueva idea</span></a>
      ${lista.map((i) => postit(i, volver)).join('')}
    </div>
    ${conHechas && hechas.length ? `<button type="button" class="boton pequeno secundario" id="b-ver-hechas" style="margin-bottom:16px">${verHechas ? 'Ocultar las hechas' : `Ver también las hechas (${hechas.length})`}</button>` : ''}`;
}

export function enlazarIdeas(repintar) {
  $$('[data-hecha]').forEach((b) => b.addEventListener('click', async (ev) => {
    ev.preventDefault();
    const i = D.obtener(b.dataset.hecha);
    if (!i) return;
    i.hecha = !i.hecha;
    i.hechaEl = i.hecha ? new Date().toISOString().slice(0, 10) : '';
    await D.guardar(i);
    repintar();
  }));
  $('#b-ver-hechas')?.addEventListener('click', () => { verHechas = !verHechas; repintar(); });
}

// Escribir o editar una idea.
export function vistaIdea(id, q) {
  const existente = id && id !== 'nueva' ? D.obtener(id) : null;
  const i = existente || { tipo: 'idea', texto: '', hecha: false };
  const volver = `#/${q.volver || 'hoy'}`;
  marco(existente ? 'Idea' : 'Nueva idea', `
    <form id="f-idea" class="formulario">
      <div class="postit grande">
        <textarea name="texto" rows="7" placeholder="Escribe la idea… o toca el micrófono del teclado para dictarla" required>${esc(i.texto)}</textarea>
      </div>
      <p class="ayuda">Para dictarla, toca el micrófono del teclado del móvil. Se guarda cifrada, como todo lo demás.</p>
      <div class="botones">
        <button class="boton" type="submit">Guardar</button>
        ${existente ? `<button class="boton secundario" type="button" id="b-hecha">${i.hecha ? 'Volver a pendiente' : 'Marcar como hecha'}</button>
        <button class="boton peligro" type="button" id="b-borrar">Borrar</button>` : ''}
      </div>
    </form>`, { volver, pestana: q.volver === 'diario' ? 'diario' : 'hoy', editable: true });
  const f = $('#f-idea');
  if (!existente) f.texto.focus();
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const texto = f.texto.value.trim();
    if (!texto) return;
    i.texto = texto;
    await D.guardar(i);
    ir(volver);
  });
  $('#b-hecha')?.addEventListener('click', async () => {
    i.texto = f.texto.value.trim() || i.texto;
    i.hecha = !i.hecha;
    i.hechaEl = i.hecha ? new Date().toISOString().slice(0, 10) : '';
    await D.guardar(i);
    ir(volver);
  });
  $('#b-borrar')?.addEventListener('click', async () => {
    if (!confirm('¿Borrar esta idea?')) return;
    await D.borrar(i.id);
    ir(volver);
  });
}
