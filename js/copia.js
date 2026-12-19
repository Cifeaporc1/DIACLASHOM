// Restaurar una copia de seguridad (el .json que descarga Ajustes). Sin pantallas, para poder probarlo en node.
// La copia lleva cada registro cifrado con la llave de su cuenta; aquí se descifra y se compara con lo que hay.
import * as C from './cripto.js';

export function validarCopia(copia) {
  if (!copia || typeof copia !== 'object' || copia.app !== 'DIACLASHOM') throw new Error('Este archivo no es una copia de seguridad de DIACLASHOM.');
  if (!Array.isArray(copia.registros) || !copia.sal || !copia.verificador || !copia.iteraciones) throw new Error('La copia está incompleta: le faltan los registros o los datos para abrirla.');
  return copia;
}

// ¿La copia es de esta misma cuenta y clave? Entonces se abre con la llave que ya está en uso.
export const mismaClave = (copia, perfil) => copia.sal === perfil.sal && copia.verificador === perfil.verificador;

// Devuelve la llave para abrir la copia: la actual si es de la misma clave; si no, la que sale de claveCopia.
// Sin claveCopia y con otra clave, lanza un error con codigo 'clave' para que la pantalla la pida.
export async function llaveDeCopia(copia, { perfil, llaveActual, claveCopia = null }) {
  if (mismaClave(copia, perfil)) return llaveActual;
  if (!claveCopia) { const e = new Error('Esta copia se hizo con otra clave. Escribe la clave que tenías cuando la descargaste.'); e.codigo = 'clave'; throw e; }
  const llave = await C.llaveCifrado(claveCopia, copia.sal, copia.iteraciones);
  if (!(await C.comprobarVerificador(llave, copia.verificador))) { const e = new Error('Esa no es la clave de la copia.'); e.codigo = 'clave'; throw e; }
  return llave;
}

export async function descifrarCopia(copia, llave) {
  const objetos = [];
  let ilegibles = 0;
  for (const r of copia.registros) {
    if (!r || r.borrado || !r.id || !r.datos) continue;
    try {
      const o = await C.descifrar(llave, r.datos, r.id);
      if (o && !o.borrado && o.tipo) objetos.push({ ...o, id: r.id });
    } catch { ilegibles++; }
  }
  return { objetos, ilegibles };
}

// Registros que la app crea al empezar (cada cuenta con sus propios identificadores): se emparejan por su
// clave natural para no duplicar módulos, grupos ni alumnos al restaurar una copia de otra cuenta.
const CLAVE_NATURAL = {
  modulo: (o) => o.codigo,
  grupo: (o) => o.codigo,
  alumno: (o) => o.clave,
  listas: () => 'listas',
  curso: (o) => o.nombre || 'curso',
  horario: (o) => o.curso || 'horario',
};

// Texto comparable de un registro: sin la fecha de modificación y con las claves ordenadas.
function huella(o) {
  const orden = (v) => (Array.isArray(v) ? v.map(orden) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().filter((k) => k !== 'mod' && k !== 'id').map((k) => [k, orden(v[k])])) : v);
  return JSON.stringify(orden(o));
}

// objetos: los de la copia; actuales: Map id → registro de la app.
// Cada registro de la copia queda como «nuevo» (no está), «igual» o «distinto» (está y ha cambiado), con el id
// que tendrá en la app (el suyo, o el del registro equivalente si es de los que se crean al empezar).
export function compararCopia(objetos, actuales) {
  const porNatural = new Map();
  for (const a of actuales.values()) {
    const f = CLAVE_NATURAL[a.tipo];
    if (f) porNatural.set(`${a.tipo}|${f(a)}`, a);
  }
  const nuevos = [], iguales = [], distintos = [];
  for (const o of objetos) {
    let actual = actuales.get(o.id);
    if (!actual && CLAVE_NATURAL[o.tipo]) actual = porNatural.get(`${o.tipo}|${CLAVE_NATURAL[o.tipo](o)}`);
    if (!actual) { nuevos.push(o); continue; }
    const destino = { ...o, id: actual.id };
    if (huella(destino) === huella(actual)) iguales.push(destino); else distintos.push(destino);
  }
  return { nuevos, iguales, distintos };
}

// Cuántos de cada clase, para enseñarlo antes de restaurar.
const NOMBRES = { alumno: 'alumnos', sesion: 'sesiones', anotacion: 'anotaciones', charla: 'charlas', reunion: 'reuniones', practica: 'prácticas', calificacion: 'calificaciones', libreta: 'libretas', revisionLibreta: 'revisiones de libreta', faltas: 'faltas', apartados: 'apartados', final: 'notas finales', examen: 'exámenes', correccion: 'correcciones', documento: 'documentos', modulo: 'módulos', grupo: 'grupos' };
export function resumenTipos(lista) {
  const n = {};
  for (const o of lista) n[o.tipo] = (n[o.tipo] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([t, k]) => `${k} ${NOMBRES[t] || t}`).join(', ');
}
