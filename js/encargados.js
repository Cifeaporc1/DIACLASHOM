// Tabla de prácticas del encargado de una evaluación (13-12-2026).
// Columnas: cada práctica de la evaluación, con su encargado y su fecha (1.º en orden de lista, 2.º al revés).
// Filas: los alumnos en el mismo orden. Cada día, tres subcolumnas: la nota del encargado (en su propio día, la de
// Claude a sus ítems), la de Luis (editable aquí) y la media, que es lo que cuenta. Al final, la media de la evaluación.
import * as D from './datos.js';
import * as N from './notas.js';
import * as E from './encargado.js';
import { matriz } from './informe-encargado.js';
import { esc, fechaCorta, modulo, modulos, alumnosDe, etiqueta, nombreCortoHTML, nombre, diferido, colorModulo, puntoModulo } from './util.js';

let marco = null;
export function configurar(opciones) { marco = opciones.marco; }
const raiz = () => document.getElementById('app');
const $ = (s) => raiz().querySelector(s);
const $$ = (s) => [...raiz().querySelectorAll(s)];

const fmt = (x, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? '' : String(Math.round(x * 10 ** d) / 10 ** d).replace('.', ','));
const MARCAS = { falta: 'F', justificada: 'J', noPreparado: 'NP' };

export function practicasDe(mod, ev) {
  return D.porTipo('practica').filter((p) => N.practicaEnEv(p, mod, ev, modulos()));
}

export function vistaEncargados(codigo, q = {}) {
  const mods = modulos();
  const m = modulo(codigo) || mods[0];
  const ev = Number(q.ev) || 1;
  const orden = alumnosDe(m.grupo).map((a) => a.clave);
  const claves = E.ORDEN_DESCENDENTE[m.grupo] ? [...orden].reverse() : orden;
  const pr = practicasDe(m, ev);
  const { cols, filas } = matriz(pr, claves);
  const comunes = N.modulosComunes(m.codigo, mods);
  const sinCE = D.porTipo('practica').filter((p) => N.modulosDePractica(p, mods).includes(m.codigo) && !(p.ces || []).some((x) => comunes.includes(x.modulo)));
  const celda = (c, clave, k) => {
    const p = cols[k].p;
    if (c.marca === 'encargado') return `<td class="enc-dia">${fmt(c.enc) || '—'}</td><td class="enc-dia">${fmt(c.luis) || '—'}</td><td class="media enc-dia"><a href="#/practica/${esc(p.id)}">${fmt(c.media) || '—'}</a><small>×2</small></td>`;
    if (c.marca) return `<td colspan="2" class="marca ${c.marca}">${MARCAS[c.marca]}</td><td class="media">${fmt(c.media)}</td>`;
    return `<td>${fmt(c.enc)}</td><td><input type="text" inputmode="decimal" class="nota mini" data-p="${esc(p.id)}" data-clave="${esc(clave)}" value="${esc(fmt(c.luis))}" aria-label="Tu nota a ${esc(nombre(clave))} el ${esc(p.fecha)}"></td><td class="media" data-media>${fmt(c.media)}</td>`;
  };
  marco(`Prácticas del encargado · ${etiqueta(m.codigo)}`, `
    <div class="segmento">${mods.map((x) => `<a href="#/encargados/${esc(x.codigo)}?ev=${ev}" data-color="${colorModulo(x.codigo)}" class="${x.codigo === m.codigo ? 'activo' : ''}">${puntoModulo(x.codigo)}${esc(etiqueta(x.codigo))}</a>`).join('')}</div>
    <div class="segmento">${Array.from({ length: m.evaluaciones || 3 }, (_, i) => i + 1).map((n) => `<a href="#/encargados/${esc(m.codigo)}?ev=${n}" class="${n === ev ? 'activo' : ''}">${n}.ª ev.</a>`).join('')}</div>
    <p class="ayuda">Cada columna es una práctica con su encargado y su fecha; cada fila, un alumno (${E.ORDEN_DESCENDENTE[m.grupo] ? 'del último al primero de la lista' : 'en orden de lista'}).
      En cada día: <b>E</b> = nota del encargado (en su propio día, la valoración de Claude a sus ítems), <b>Tú</b> = la tuya (puedes ponerla aquí) y <b>M</b> = media, que es lo que cuenta.
      Falta sin justificar (F) y no preparado (NP) = 0; justificada (J) = 5; el día de encargado cuenta doble. La última columna es la media de las prácticas de la evaluación.</p>
    ${sinCE.length ? `<p class="mensaje aviso">${sinCE.length} práctica${sinCE.length > 1 ? 's' : ''} de este módulo sin CE: no ${sinCE.length > 1 ? 'salen' : 'sale'} en ninguna evaluación. ${sinCE.map((p) => `<a href="#/practica/${esc(p.id)}">${esc(fechaCorta(p.fecha))}</a>`).join(', ')}</p>` : ''}
    ${cols.length ? `<div class="tabla-notas tabla-enc"><table>
      <thead>
        <tr><th rowspan="2" class="fijo">Alumno</th>${cols.map(({ p, encargado }) => `<th colspan="3" class="dia"><a href="#/practica/${esc(p.id)}">${encargado ? nombreCortoHTML(encargado) : '<i>sin encargado</i>'}<br><small>${esc(fechaCorta(p.fecha))}</small></a></th>`).join('')}<th rowspan="2" class="final">Media<br>${ev}.ª ev.</th></tr>
        <tr>${cols.map(() => '<th>E</th><th>Tú</th><th>M</th>').join('')}</tr>
      </thead>
      <tbody>${filas.map(({ clave, celdas, media }) => `<tr data-clave="${esc(clave)}"><th scope="row" class="fijo">${nombreCortoHTML(clave)}</th>${celdas.map((c, k) => celda(c, clave, k)).join('')}<td class="final ${media !== null && media < 5 ? 'bajo' : ''}" data-final><strong>${fmt(media)}</strong></td></tr>`).join('')}</tbody>
    </table></div>
    <p class="ayuda">En el apartado «Prácticas» de la nota por apartados, a esta media se suman los trabajos y la observación directa de la evaluación${N.conCifeafarm(m, ev) ? '' : ', y el uso de CIFEAFARM'}, cada uno como una nota más.</p>`
      : '<p class="vacio">No hay prácticas de esta evaluación en este módulo.</p>'}
  `, { volver: '#/notas', pestana: 'notas' });

  const guardar = diferido(async (p) => { await D.guardar(p); }, 400);
  $$('input[data-p]').forEach((inp) => inp.addEventListener('input', () => {
    const p = D.obtener(inp.dataset.p);
    const f = (p.filas[inp.dataset.clave] = p.filas[inp.dataset.clave] || {});
    const v = N.aNumero(inp.value);
    if (inp.value.trim() === '') delete f.valor;
    else if (v === null || v < 0 || v > 10) { inp.classList.add('invalido'); return; } else f.valor = v;
    inp.classList.remove('invalido');
    const td = inp.closest('td').nextElementSibling;
    td.textContent = fmt(N.valorPractica(f)?.valor);
    const tr = inp.closest('tr');
    const fila = matriz(practicasDe(m, ev), [inp.dataset.clave]).filas[0];
    tr.querySelector('[data-final]').innerHTML = `<strong>${fmt(fila.media)}</strong>`;
    guardar(p);
  }));
}
