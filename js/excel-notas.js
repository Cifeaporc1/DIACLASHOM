// Excel de las tablas de la pantalla Notas (módulo y evaluación elegidos): cada tabla por separado o todas en un
// archivo, una hoja por tabla. Se genera en el aparato con SheetJS; no sale nada a la red.
import * as D from './datos.js';
import * as N from './notas.js';
import * as E from './encargado.js';
import { matriz } from './informe-encargado.js';
import { practicasDe } from './encargados.js';
import { escribirLibro } from './exportar.js';
import { modulo, alumnosDe, alumno, listas, etiqueta, nombreCompleto } from './util.js';

const r2 = (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? '' : Math.round(Number(v) * 100) / 100);
const bol = (t) => (t === '—' || t === undefined || t === null ? '' : t);
const MARCAS_TABLA = { falta: 'F', justificada: 'J', noPreparado: 'NP' };
const fechaES = (iso) => (iso ? iso.split('-').reverse().join('/') : '');

// Las tablas, en el orden de la pantalla. «id» se usa en el botón y en el nombre del archivo.
export const TABLAS = [
  ['alumnos', 'Alumnos'],
  ['ce-ra', 'Cálculo por CE y RA'],
  ['apartados', 'Por apartados'],
  ['examen', 'Examen teórico'],
  ['encargado', 'Prácticas del encargado'],
  ['libreta', 'Libreta'],
  ['faltas', 'Faltas'],
  ['final', 'Nota final'],
];

function alumnoCols(clave, conNombres) {
  return conNombres ? { Clave: clave, Alumno: nombreCompleto(alumno(clave)) || clave, NRE: alumno(clave)?.nre || '' } : { Alumno: clave };
}

// Devuelve [nombreHoja, filas] de una tabla. Las filas son objetos {columna: valor}.
export function tabla(id, codigoModulo, ev, { conNombres = false, ctx = null } = {}) {
  const m = modulo(codigoModulo);
  const c = ctx || N.contexto(D.porTipo, listas());
  const al = (clave) => alumnoCols(clave, conNombres);
  const claves = alumnosDe(m.grupo).map((a) => a.clave);
  const rasEv = m.ra.filter((r) => r.ev === ev);
  const titulo = TABLAS.find((t) => t[0] === id)?.[1] || id;

  if (id === 'alumnos' || id === 'ce-ra') {
    return [titulo, claves.map((clave) => {
      const b = N.notaBoletin(m, ev, clave, c);
      const e = b.ce;
      const fila = { ...al(clave) };
      if (id === 'alumnos') Object.assign(fila, { 'Real CE/RA': r2(e.real), 'Real apartados': r2(b.ap.real), [`Boletín (${b.modelo === 'apartados' ? 'apartados' : 'CE/RA'})`]: bol(b.boletinTexto) });
      else Object.assign(fila, { 'Boletín': bol(b.boletinTexto), 'Por CE/RA': r2(e.real) });
      for (const r of rasEv) fila[r.codigo] = r2(e.ras.find((x) => x.codigo === r.codigo)?.valor);
      fila['Ajuste'] = e.ajuste ? r2(e.ajuste) : '';
      if (id === 'ce-ra') fila['Por apartados (comparar)'] = r2(b.ap.real);
      fila['Estado'] = e.perdidaEC ? 'NE: supera el límite de faltas' : e.sinLibreta ? 'NE: sin libreta' : e.completa ? (e.faltanCE ? `Faltan ${e.faltanCE} CE` : 'Completa') : 'Provisional';
      return fila;
    })];
  }

  if (id === 'apartados') {
    return [titulo, claves.map((clave) => {
      const b = N.notaBoletin(m, ev, clave, c);
      const fila = { ...al(clave), 'Boletín': bol(b.boletinTexto) };
      for (const p of b.ap.partes) {
        fila[`${p.nombre} ${Math.round(p.peso * 100)} %`] = r2(p.valor);
        if (p.manual !== null) fila[`${p.nombre}: a mano`] = `Sí (calculada ${p.calculada === null ? '—' : r2(p.calculada)})`;
        if (p.aclaracion) fila[`${p.nombre}: aclaración`] = p.aclaracion;
      }
      const act = b.ap.partes.find((p) => p.id === 'actitud');
      fila['Faltas sin justificar (h)'] = r2(act?.faltasEv?.injustificadas) || '';
      fila['Por apartados'] = r2(b.ap.real);
      fila['Por CE/RA (comparar)'] = r2(b.ce.real);
      fila['Estado'] = b.ap.real !== null && !b.ap.completa ? 'Provisional (falta algún apartado)' : '';
      return fila;
    }).map(rellenar)];
  }

  if (id === 'examen') {
    const filas = claves.map((clave) => {
      const p = N.notaApartados(m, ev, clave, c).partes.find((x) => x.id === 'examen');
      const fila = { ...al(clave) };
      for (const it of p.items || []) fila[`${it.titulo} (${fechaES(it.fecha)})`] = r2(it.valor);
      fila['Examen teórico'] = r2(p.valor);
      return fila;
    });
    return [titulo, filas.map(rellenar)];
  }

  if (id === 'encargado') {
    const orden = E.ORDEN_DESCENDENTE[m.grupo] ? [...claves].reverse() : claves;
    const { cols, filas } = matriz(practicasDe(m, ev), orden);
    const cab = cols.map(({ p, encargado }) => `${fechaES(p.fecha)} ${encargado ? (conNombres ? nombreCompleto(alumno(encargado)) || encargado : encargado) : 'sin encargado'}`);
    return [titulo, filas.map(({ clave, celdas, media }) => {
      const fila = { ...al(clave) };
      celdas.forEach((x, k) => {
        const marca = x.marca && x.marca !== 'encargado' ? (MARCAS_TABLA[x.marca] || x.marca) : '';
        fila[`${cab[k]} · E`] = marca || r2(x.enc);
        fila[`${cab[k]} · Tú`] = marca ? '' : r2(x.luis);
        fila[`${cab[k]} · M`] = x.marca === 'encargado' && x.media !== null ? `${r2(x.media)} (×2)` : r2(x.media);
      });
      fila[`Media ${ev}.ª ev.`] = r2(media);
      return fila;
    })];
  }

  if (id === 'libreta') {
    const apartados = listas().libretaApartados || [];
    const l = D.porTipo('libreta').find((x) => x.grupo === m.grupo && Number(x.ev) === Number(ev));
    return [titulo, claves.map((clave) => {
      const f = l?.filas?.[clave] || {};
      const fila = { ...al(clave), '¿La entrega?': f.entregada === true ? 'Sí' : f.entregada === false ? 'No' : '' };
      apartados.forEach((a, i) => { fila[`${a.nombre} ${Math.round(a.peso * 100)} %`] = r2(N.aNumero((f.apartados || [])[i])); });
      fila['Nota'] = f.entregada === false ? 0 : r2(N.notaLibreta(f, apartados));
      fila['Comentario'] = f.comentario || '';
      return fila;
    })];
  }

  if (id === 'faltas') {
    return [titulo, claves.map((clave) => {
      const fa = N.faltasDe(m, ev, clave, c);
      const h = N.faltasHasta(m, ev, clave, c);
      return { ...al(clave), 'Sin justificar (h)': r2(fa.injustificadas), 'Justificadas (h)': r2(fa.justificadas), 'Acumulado (h)': r2(h.total), '% de las horas del módulo': r2(h.pct * 100), 'Límite (h)': r2(N.limiteFaltas(m)), 'Supera': h.supera ? 'Sí: NE' : '' };
    })];
  }

  if (id === 'final') {
    return [titulo, claves.map((clave) => {
      const f = N.notaFinal(m, clave, c);
      const fa = N.notaFinalApartados(m, clave, c);
      const fila = { ...al(clave) };
      for (let n = 1; n <= m.evaluaciones; n++) {
        const b = N.notaBoletin(m, n, clave, c);
        fila[`${n}.ª ev. (${b.modelo === 'apartados' ? 'apartados' : 'CE/RA'})`] = bol(b.boletinTexto);
      }
      Object.assign(fila, {
        'Final consignada': f.consignada ?? '', 'Propuesta': f.propuesta ?? '', 'FC real': r2(f.fcReal),
        'Por apartados': fa.boletinTexto === 'Sin libreta' ? 'Sin libreta' : r2(fa.real), 'Por apartados (boletín)': bol(fa.boletinTexto),
        'FC boletín': f.fcBoletin ?? '', 'Empresa': f.fe === 'exento' ? 'Exento' : f.fe === 'nocursa' ? 'No cursa' : r2(f.fe),
        'Caso': f.casoTexto || '', 'Candidato MH': f.candidatoMH ? 'Sí' : '',
      });
      return fila;
    })];
  }
  throw new Error(`Tabla desconocida: ${id}`);
}

// Que todas las filas tengan las mismas columnas (en Excel la cabecera sale de la primera fila).
function rellenar(fila, _i, todas) {
  const cols = [...new Set(todas.flatMap((f) => Object.keys(f)))];
  return Object.fromEntries(cols.map((k) => [k, fila[k] ?? '']));
}

export function hojasNotas(codigoModulo, ev, ids, opciones = {}) {
  const ctx = N.contexto(D.porTipo, listas());
  return ids.map((id) => tabla(id, codigoModulo, ev, { ...opciones, ctx }));
}

export function nombreArchivo(codigoModulo, ev, id, conNombres) {
  return `notas-${codigoModulo}-${ev}ev${id ? `-${id}` : ''}${conNombres ? '-con-nombres' : ''}.xlsx`;
}

export async function descargar(codigoModulo, ev, id, { conNombres = false } = {}) {
  const ids = id ? [id] : TABLAS.map((t) => t[0]);
  await escribirLibro(hojasNotas(codigoModulo, ev, ids, { conNombres }), nombreArchivo(codigoModulo, ev, id, conNombres));
}
