// Uso de CIFEAFARM → propuesta de nota. Sin pantallas: solo cálculo (pruebas en pruebas/uso.test.mjs).
//
// Fórmula aprobada por Luis el 27-12-2026 (sustituye a la de días de prácticas × calidad):
//  - Entradas, hasta 4 puntos: días distintos en que usa la app.
//  - Registros, hasta 6 puntos: registros y tareas del protocolo que nadie le ha corregido.
//  - Extra, hasta 1 punto: 0,1 por cada registro de otros que corrige (las correcciones deshechas no cuentan).
//  - Total con un decimal y tope de 10.
//  - Objetivo por semana (Luis, 27-12-2026): 3 días y 6 registros. Los días tienen tope en cada semana (de lunes
//    a domingo): los que pasan de 3 no compensan otra. Los registros sí compensan entre semanas. Lo que hay que reunir en el rango es el
//    objetivo semanal × días del rango / 7, así que las semanas incompletas de los extremos piden su parte.

export const OBJETIVO = { dias: 3, registros: 6 };

const r1 = (x) => Math.round(x * 10 + 1e-9) / 10;
const n = (x) => Number(x) || 0;

export const diasDelRango = (desde, hasta) => Math.round((Date.parse(`${hasta}T00:00Z`) - Date.parse(`${desde}T00:00Z`)) / 864e5) + 1;

// Lo que hay que reunir en todo el rango: { dias, registros }
export function meta(objetivo, desde, hasta) {
  const semanas = diasDelRango(desde, hasta) / 7;
  return { dias: objetivo.dias * semanas, registros: objetivo.registros * semanas };
}

// rango: { desde, hasta }; fila.semanas: [{ lunes, dias, validos }]
export function puntos(fila, objetivo, rango) {
  if (!fila || !(objetivo?.dias > 0) || !(objetivo?.registros > 0) || !(diasDelRango(rango?.desde, rango?.hasta) > 0)) return null;
  const m = meta(objetivo, rango.desde, rango.hasta);
  const suma = (k, tope) => (fila.semanas || []).reduce((s, x) => s + Math.min(tope, n(x[k])), 0);
  const cuentan = { dias: suma('dias', objetivo.dias), registros: suma('validos', Infinity) };
  const entradas = 4 * Math.min(1, cuentan.dias / m.dias);
  const registros = 6 * Math.min(1, cuentan.registros / m.registros);
  const extra = Math.min(1, 0.1 * n(fila.correcciones_hechas));
  return { entradas, registros, extra, cuentan, total: r1(Math.min(10, entradas + registros + extra)) };
}

export function propuesta(fila, objetivo, rango) {
  return puntos(fila, objetivo, rango)?.total ?? null;
}

export function resumen(fila, objetivo, rango) {
  if (!fila) return 'Sin datos de CIFEAFARM';
  const p = puntos(fila, objetivo, rango);
  const c = (x) => String(r1(x)).replace('.', ',');
  const partes = `${fila.dias_uso} días con uso · ${fila.registros} registros (${fila.registros_corregidos} corregidos por otros) · ${fila.tareas} tareas · ${fila.correcciones_hechas} corregidos a otros`;
  return p ? `${partes} · cuentan ${p.cuentan.dias} días (tope por semana) y ${p.cuentan.registros} registros → ${c(p.entradas)} + ${c(p.registros)} + ${c(p.extra)}` : partes;
}

// Filas de la calificación al crearla o actualizarla. Se conserva lo que Luis ha cambiado a mano: la nota que ya no es
// la propuesta que se le puso y el comentario que ya no es el automático. Una nota borrada vuelve a la propuesta.
// nuevas: { clave: { propuesta, comentario, uso } }
export function mezclarFilas(previas, nuevas, ce) {
  const out = { ...(previas || {}) };
  const conservadas = [];
  for (const [clave, x] of Object.entries(nuevas)) {
    const a = previas?.[clave];
    const nota = a?.notas?.[ce];
    const aMano = nota !== undefined && nota !== null && nota !== '' && nota !== a.propuesta;
    const comentarioPropio = !!a?.comentario && a.comentario !== a.comentarioAuto;
    if (aMano) conservadas.push(clave);
    out[clave] = {
      ...(a || {}),
      notas: { ...(a?.notas || {}), [ce]: aMano ? nota : x.propuesta },
      propuesta: x.propuesta,
      comentario: comentarioPropio ? a.comentario : x.comentario,
      comentarioAuto: x.comentario,
      uso: x.uso,
    };
  }
  return { filas: out, conservadas };
}

// Emparejamiento inicial: alias de CIFEAFARM y claves de DIACLASHOM, los dos en orden natural
const natural = (a, b) => String(a).localeCompare(String(b), 'es', { numeric: true });
export function emparejarPorOrden(alias, claves, previo = {}) {
  const out = { ...previo };
  const libresA = alias.filter((a) => !out[a]).sort(natural);
  const usadas = new Set(Object.values(out));
  const libresC = claves.filter((c) => !usadas.has(c));
  libresA.forEach((a, i) => { if (libresC[i]) out[a] = libresC[i]; });
  return out;
}

// Fechas de una evaluación del grupo, sacadas del calendario escolar: { desde, hasta } o null
export function periodoEvaluacion(eventos, grupo, ev, ultima = false) {
  const e = (eventos || []).find((x) => x.clase === 'periodo' && (x.grupos || []).includes(grupo) && new RegExp(`^${ev}\\.ª evaluación$`).test(x.texto))
    // La última evaluación sale en el calendario como «1.ª (evaluación) final ordinaria»
    || (ultima ? (eventos || []).find((x) => x.clase === 'periodo' && (x.grupos || []).includes(grupo) && /^1\.ª (evaluación )?final ordinaria/.test(x.texto)) : null);
  return e ? { desde: e.fecha, hasta: e.hasta } : null;
}
