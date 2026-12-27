// Motor de cálculo de notas de DIACLASHOM. Sin pantallas: solo datos de entrada y resultados.
//
// Reglas (acordadas con Luis el 17-10-2026, sobre las tablas del curso 2026-2027):
//  - CE PP: media ponderada de las notas diarias de prácticas. Día normal: nota de ejecución, peso 1.
//    Día de encargado: media de sus 5 ítems (cada uno al 20 %), peso 2. Desde el 13-12-2026 hay dos valoraciones de
//    los ítems, la de Claude al leer el informe y la de Luis, y la nota del día es la media de las dos (o la que haya).
//    Falta sin justificar: 0, peso 1. Falta justificada: 5, peso 1 (desde el 13-12-2026; antes no contaba).
//    Le tocaba de encargado y no vino preparado: 0, peso 1 (práctica no valorada).
//    Un examen práctico final sustituye a la nota de ese CE PP.
//    En módulos con libreta imprescindible (1279), sin libreta entregada el CE PP vale 0.
//  - CE TP: media de las notas de trabajo del CE más la libreta de esa evaluación como un trabajo más.
//    Como en las tablas, la libreta solo entra si el CE tiene al menos una nota de trabajo.
//  - CE PE y OD: media de las notas.
//  - RA: media ponderada de los CE con nota, por su peso en el RA.
//  - Uso de CIFEAFARM (instrumento USO): propuesta que Luis ajusta a mano; cuenta como una nota más del CE
//    (desde la 0.31.0, solo si es de la misma evaluación que el CE, para no mover evaluaciones ya cerradas),
//    con peso 1, tanto si el CE es PP (como un día de prácticas) como si es TP (como un trabajo).
//  - Evaluación: nota real = media ponderada de los RA de la evaluación + ajuste de actitud (−1 a +1),
//    con dos decimales. Boletín = real redondeada (x,5 sube), mínimo 1, máximo 4 si algún RA < 5.
//  - Práctica de un día con nota del profesor y nota del encargado: cuenta la media de las dos (07-12-2026).
//
// Nota por apartados (pedida por Luis el 07-12-2026, en los tres módulos, junto al cálculo por CE/RA; sin nota mínima):
//    Examen 45 % · Prácticas 20 % · Libreta 10 % · CIFEAFARM 10 % · Faltas y actitud 15 % (Luis, 27-12-2026).
//    La 1.ª evaluación de 2026-2027 conserva el reparto anterior: Prácticas 20 % (con CIFEAFARM dentro) y Libreta 20 %.
//    Luis elige cuál de los dos cálculos va al boletín.
//  - Examen: media de las pruebas escritas (PE) de la evaluación. Las recuperaciones y finales no entran aquí.
//  - Prácticas: media ponderada de las prácticas de la evaluación con las mismas reglas que el CE PP
//    (encargado ×2, falta 0, justificada 5, no preparado 0) más los trabajos (TP) y la observación directa (OD)
//    de la evaluación, cada uno como una nota más con peso 1.
//  - CIFEAFARM: la calificación de uso de esa evaluación (js/uso.js). En 1.º vale la misma para 1274 y 1276.
//  - Libreta: la nota de la libreta de la evaluación (sus apartados ponderados).
//  - Faltas y actitud: la pone Luis a mano; la app solo le enseña las faltas.
//  - Cada apartado admite una nota a mano que sustituye a la calculada y una aclaración (por si hay reclamación).

export const INSTRUMENTOS = {
  PE: 'Prueba escrita',
  PP: 'Ejecución práctica',
  TP: 'Trabajo o producto',
  OD: 'Observación directa',
  EXP: 'Examen práctico final',
  USO: 'Uso de CIFEAFARM',
};

export const esNum = (x) => typeof x === 'number' && Number.isFinite(x);

export function aNumero(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function redondear(x) {
  return Math.floor(x + 0.5 + 1e-9);
}
export function dosDecimales(x) {
  return Math.round(x * 100 + 1e-9) / 100;
}

export function mediaPonderada(pares) {
  let s = 0;
  let w = 0;
  for (const [v, p] of pares) { s += v * p; w += p; }
  return w ? s / w : null;
}

const fmtN = (x) => String(Math.round(x * 100) / 100).replace('.', ',');

export function notaEncargado(items) {
  if (!Array.isArray(items) || items.length < 5) return null;
  const v = items.slice(0, 5).map(aNumero);
  if (v.some((x) => x === null)) return null;
  return v.reduce((a, b) => a + b, 0) / 5;
}

// Nota del encargado de un día: media de la valoración de Luis (items) y la de Claude al leer el informe (itemsClaude).
export function notaEncargadoDia(f) {
  if (!f) return null;
  const luis = notaEncargado(f.items);
  const claude = notaEncargado(f.itemsClaude);
  if (luis !== null && claude !== null) return (luis + claude) / 2;
  return luis ?? claude;
}

export function notaLibreta(fila, apartados) {
  if (!fila || fila.entregada !== true) return null;
  const v = (fila.apartados || []).map(aNumero);
  if (v.length < apartados.length || v.slice(0, apartados.length).some((x) => x === null)) return null;
  return apartados.reduce((s, a, i) => s + v[i] * a.peso, 0);
}

// Valor de la libreta que entra en el cálculo: nota si está entregada y completa, 0 si no se entregó, null si no hay dato.
function valorLibreta(fila, apartados) {
  if (!fila || fila.entregada === undefined || fila.entregada === null || fila.entregada === '') return null;
  if (fila.entregada === false) return 0;
  return notaLibreta(fila, apartados);
}

const tieneCE = (lista, modulo, codigo) => (lista || []).some((x) => x.modulo === modulo && x.codigo === codigo);

// Notas del uso de CIFEAFARM de este CE (ya ajustadas por Luis)
function notasUso(mod, ce, clave, ctx, out) {
  const v = [];
  for (const c of ctx.calificaciones || []) {
    if (c.instrumento !== 'USO' || c.modulo !== mod.codigo || !(c.ces || []).includes(ce.codigo)) continue;
    if (c.ev && Number(c.ev) !== Number(ce.ev)) continue;
    const n = aNumero(c.filas?.[clave]?.notas?.[ce.codigo]);
    if (n !== null) { v.push(n); out.aportes.push({ fecha: c.fecha, valor: n, peso: 1, motivo: c.titulo || INSTRUMENTOS.USO }); }
  }
  return v;
}

// Valor de un día de prácticas para un alumno: { valor, peso, motivo } o null si ese día no cuenta.
export function valorPractica(f) {
  if (!f) return null;
  if (f.asiste === 'falta') return { valor: 0, peso: 1, motivo: 'Falta sin justificar' };
  if (f.asiste === 'justificada') return { valor: 5, peso: 1, motivo: 'Falta justificada' };
  if (f.noPreparado) return { valor: 0, peso: 1, motivo: 'No vino preparado de encargado' };
  if (f.rol === 'encargado') {
    const n = notaEncargadoDia(f);
    const luis = notaEncargado(f.items);
    const claude = notaEncargado(f.itemsClaude);
    return n === null ? null : { valor: n, peso: 2, motivo: luis !== null && claude !== null ? `Encargado (tuya ${fmtN(luis)} · Claude ${fmtN(claude)})` : 'Encargado', prof: luis, claude };
  }
  const prof = aNumero(f.valor);
  const enc = aNumero(f.valorEnc);
  if (prof !== null && enc !== null) return { valor: (prof + enc) / 2, peso: 1, motivo: `Práctica (tu nota ${prof} · encargado ${enc})`, prof, enc };
  if (prof !== null) return { valor: prof, peso: 1, motivo: 'Práctica', prof };
  if (enc !== null) return { valor: enc, peso: 1, motivo: 'Práctica (solo nota del encargado)', enc };
  return null;
}

// ctx: { practicas, calificaciones, libretas, ajustes, apartadosLibreta }
export function notaCE(mod, ce, clave, ctx) {
  const out = { codigo: ce.codigo, instrumento: ce.instrumento, peso: ce.peso, valor: null, estado: '', aportes: [] };
  const libreta = (ctx.libretas || []).find((l) => l.grupo === mod.grupo && Number(l.ev) === Number(ce.ev));
  const filaLibreta = libreta?.filas?.[clave];

  if (ce.instrumento === 'PP') {
    const pares = [];
    for (const p of ctx.practicas || []) {
      if (!tieneCE(p.ces, mod.codigo, ce.codigo)) continue;
      const d = valorPractica(p.filas?.[clave]);
      if (!d) continue;
      pares.push([d.valor, d.peso]);
      out.aportes.push({ fecha: p.fecha, valor: d.valor, peso: d.peso, motivo: d.motivo });
    }
    for (const v of notasUso(mod, ce, clave, ctx, out)) pares.push([v, 1]);
    out.valor = mediaPonderada(pares);
    const examenes = [];
    for (const c of ctx.calificaciones || []) {
      if (c.instrumento !== 'EXP' || c.modulo !== mod.codigo || !(c.ces || []).includes(ce.codigo)) continue;
      const v = aNumero(c.filas?.[clave]?.notas?.[ce.codigo]);
      if (v !== null) examenes.push(v);
    }
    if (examenes.length) {
      out.valor = examenes.reduce((a, b) => a + b, 0) / examenes.length;
      out.estado = 'Examen práctico';
      out.aportes.push({ valor: out.valor, peso: 0, motivo: 'Examen práctico final (sustituye)' });
    }
    // La libreta es imprescindible para evaluar las prácticas: si no la entrega, sus CE PP quedan sin evaluar (NE).
    if (mod.libretaImprescindible && filaLibreta && filaLibreta.entregada === false) {
      out.valor = null;
      out.estado = 'NE: sin libreta';
      out.sinLibreta = true;
    }
    return out;
  }

  // TP, PE y OD
  const notas = [];
  for (const c of ctx.calificaciones || []) {
    if (c.instrumento === 'USO' || c.instrumento !== ce.instrumento || c.modulo !== mod.codigo || !(c.ces || []).includes(ce.codigo)) continue;
    const v = aNumero(c.filas?.[clave]?.notas?.[ce.codigo]);
    if (v !== null) { notas.push(v); out.aportes.push({ fecha: c.fecha, valor: v, peso: 1, motivo: c.titulo || INSTRUMENTOS[c.instrumento] }); }
  }
  const trabajos = notas.length; // la libreta solo entra si hay algún trabajo (el uso de CIFEAFARM no cuenta para eso)
  notas.push(...notasUso(mod, ce, clave, ctx, out));
  if (ce.instrumento === 'TP' && trabajos) {
    const lib = valorLibreta(filaLibreta, ctx.apartadosLibreta || []);
    if (lib !== null) { notas.push(lib); out.aportes.push({ valor: lib, peso: 1, motivo: filaLibreta.entregada ? 'Libreta' : 'Libreta no entregada' }); }
  }
  out.valor = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null;
  return out;
}

export function notaRA(mod, ra, clave, ctx) {
  const ces = mod.ce.filter((c) => c.ra === ra.codigo).map((c) => notaCE(mod, c, clave, ctx));
  const con = ces.filter((c) => c.valor !== null);
  return {
    codigo: ra.codigo,
    peso: ra.peso,
    ev: ra.ev,
    valor: mediaPonderada(con.map((c) => [c.valor, c.peso])),
    ces,
    faltan: ces.length - con.length,
    sinLibreta: ces.some((c) => c.sinLibreta),
  };
}

export function ajusteDe(mod, ev, clave, ctx) {
  const a = (ctx.ajustes || []).find((x) => x.modulo === mod.codigo && Number(x.ev) === Number(ev));
  const v = aNumero(a?.filas?.[clave]);
  return v === null ? 0 : Math.max(-1, Math.min(1, v));
}

// ---------- Faltas ----------
// Se meten por evaluación (horas justificadas y sin justificar). La evaluación continua se pierde
// al pasar del 30 % de las horas del módulo, contando justificadas y no justificadas (apartado 13).

export function limiteFaltas(mod) {
  return Math.round(mod.horas * mod.pctFaltas * 100) / 100;
}

export function faltasDe(mod, ev, clave, ctx) {
  const r = (ctx.faltas || []).find((x) => x.modulo === mod.codigo && Number(x.ev) === Number(ev));
  const f = r?.filas?.[clave] || {};
  return { injustificadas: aNumero(f.injustificadas) || 0, justificadas: aNumero(f.justificadas) || 0 };
}

export function faltasHasta(mod, ev, clave, ctx) {
  let inj = 0;
  let just = 0;
  for (let e = 1; e <= ev; e++) {
    const f = faltasDe(mod, e, clave, ctx);
    inj += f.injustificadas;
    just += f.justificadas;
  }
  const total = inj + just;
  const limite = limiteFaltas(mod);
  return { injustificadas: inj, justificadas: just, total, limite, pct: mod.horas ? total / mod.horas : 0, supera: total > limite };
}

export function notaEvaluacion(mod, ev, clave, ctx) {
  const ras = mod.ra.filter((r) => Number(r.ev) === Number(ev)).map((r) => notaRA(mod, r, clave, ctx));
  const con = ras.filter((r) => r.valor !== null);
  const base = mediaPonderada(con.map((r) => [r.valor, r.peso]));
  const ajuste = ajusteDe(mod, ev, clave, ctx);
  const faltanCE = ras.reduce((s, r) => s + r.faltan, 0);
  const completa = ras.length > 0 && con.length === ras.length;
  const raBajo = con.some((r) => r.valor < 5);
  let real = null;
  let boletin = null;
  if (base !== null) {
    real = dosDecimales(Math.max(0, Math.min(10, base + ajuste)));
    let b = Math.max(1, redondear(real));
    if (raBajo) b = Math.min(4, b);
    boletin = b;
  }
  const faltas = faltasHasta(mod, ev, clave, ctx);
  const perdidaEC = faltas.supera;
  const sinLibreta = ras.some((r) => r.sinLibreta);
  if (sinLibreta) { real = null; boletin = null; }
  return {
    ev: Number(ev), ras, base, ajuste, real, boletin, completa, faltanCE, raBajo, faltas, perdidaEC, sinLibreta,
    boletinTexto: perdidaEC || sinLibreta ? 'NE' : (boletin === null ? '—' : String(boletin)),
  };
}

// ---------- Nota por apartados ----------

export const PARTES = [
  { id: 'examen', nombre: 'Examen teórico', peso: 0.45 },
  { id: 'practicas', nombre: 'Prácticas', peso: 0.2 },
  { id: 'libreta', nombre: 'Libreta', peso: 0.1 },
  { id: 'cifeafarm', nombre: 'CIFEAFARM', peso: 0.1 },
  { id: 'actitud', nombre: 'Faltas y actitud', peso: 0.15 },
];
// Reparto de antes: solo la 1.ª evaluación de 2026-2027, que ya se entregó con él.
const PARTES_ANTES = [
  { id: 'examen', nombre: 'Examen teórico', peso: 0.45 },
  { id: 'practicas', nombre: 'Prácticas', peso: 0.2 },
  { id: 'libreta', nombre: 'Libreta', peso: 0.2 },
  { id: 'actitud', nombre: 'Faltas y actitud', peso: 0.15 },
];
export const partesDe = (mod, ev) => (Number(ev) === 1 && (mod.curso || '2026-2027') === '2026-2027' ? PARTES_ANTES : PARTES);
export const conCifeafarm = (mod, ev) => partesDe(mod, ev).some((p) => p.id === 'cifeafarm');
export const MODELOS = { ce: 'Cálculo por CE y RA', apartados: 'Cálculo por apartados' };

const ceDe = (mod, codigo) => mod.ce.find((c) => c.codigo === codigo);
export const tocaEv = (mod, codigos, ev) => (codigos || []).some((x) => Number(ceDe(mod, x)?.ev) === Number(ev));

// Prácticas, libreta y actitud comunes (1.º: 1274 y 1276, 14-12-2026): los módulos del mismo grupo marcados con
// `practicasComunes` comparten las prácticas (cuentan en todos aunque estén marcadas con uno solo) y la nota de actitud.
export function modulosComunes(codigo, todos = []) {
  const m = todos.find((x) => x.codigo === codigo);
  if (!m?.practicasComunes) return [codigo];
  return todos.filter((x) => x.grupo === m.grupo && x.practicasComunes).map((x) => x.codigo);
}
export const modulosDePractica = (p, todos = []) => [...new Set((p.modulos || []).flatMap((c) => modulosComunes(c, todos)))];
// ¿La práctica cuenta en este módulo y evaluación? Entra si es del módulo (o de uno que comparte con él) y alguno de
// sus CE (de cualquiera de esos módulos) es de esa evaluación.
export function practicaEnEv(p, mod, ev, todos = [mod]) {
  const base = { modulos: [...(p.modulos || []), ...(p.ces || []).map((x) => x.modulo)] };
  const ms = modulosDePractica(base, todos.length ? todos : [mod]);
  if (!ms.includes(mod.codigo)) return false;
  return (p.ces || []).filter((x) => ms.includes(x.modulo)).some((x) => {
    const mm = x.modulo === mod.codigo ? mod : todos.find((t) => t.codigo === x.modulo);
    return !!mm && Number(ceDe(mm, x.codigo)?.ev) === Number(ev);
  });
}
const media = (v) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

export function registroApartados(mod, ev, ctx) {
  return (ctx.apartados || []).find((x) => x.modulo === mod.codigo && Number(x.ev) === Number(ev));
}
// Qué cálculo va al boletín en ese módulo y evaluación. Por defecto, el de CE y RA (el de siempre).
export function modeloBoletin(mod, ev, ctx) {
  return registroApartados(mod, ev, ctx)?.boletin === 'apartados' ? 'apartados' : 'ce';
}

// Nota de un alumno en una calificación: la nota única del examen o la media de sus CE.
function notaDeCalificacion(c, clave) {
  const fl = c.filas?.[clave];
  if (!fl) return null;
  const unica = aNumero(fl.examen);
  if ((c.notaUnica || c.examen) && unica !== null) return unica;
  return media((c.ces || []).map((x) => aNumero(fl.notas?.[x])).filter((x) => x !== null));
}

// Evaluación a la que pertenece una prueba escrita y si cuenta en la nota de esa evaluación.
function evDePE(mod, c, ctx) {
  const ex = c.examen ? (ctx.examenes || []).find((x) => x.id === c.examen) : null;
  if (ex && Number(ex.ev) > 0) return { ex, cuenta: !ex.clase || ex.clase === 'parcial', ev: Number(ex.ev) };
  const evs = [...new Set((c.ces || []).map((x) => Number(ceDe(mod, x)?.ev)).filter(Boolean))];
  return { ex: null, cuenta: true, evs };
}

function parteExamen(mod, ev, clave, ctx) {
  const items = [];
  for (const c of ctx.calificaciones || []) {
    if (c.instrumento !== 'PE' || c.modulo !== mod.codigo) continue;
    const d = evDePE(mod, c, ctx);
    if (!d.cuenta || (d.ex ? d.ev !== Number(ev) : !d.evs.includes(Number(ev)))) continue;
    // CE que valora: los de sus preguntas si viene de un examen de la app; si no, los marcados en la calificación.
    const codigos = d.ex?.preguntas?.length ? [...new Set(d.ex.preguntas.map((q) => q.ce).filter(Boolean))] : (c.ces || []);
    const ces = mod.ce.filter((x) => codigos.includes(x.codigo)).map((x) => x.codigo);
    const ras = [...new Set(mod.ce.filter((x) => ces.includes(x.codigo)).map((x) => x.ra))];
    const valor = notaDeCalificacion(c, clave);
    items.push({ id: c.id, fecha: c.fecha, titulo: c.titulo || INSTRUMENTOS.PE, valor, peso: 1, ras, ces, comentario: c.filas?.[clave]?.comentario || '' });
  }
  return { items, calculada: media(items.map((x) => x.valor).filter((x) => x !== null)) };
}

// Por qué un examen teórico del módulo no aparece en la columna «Examen teórico» de una evaluación.
export function diagnosticoExamenes(mod, ev, ctx) {
  const out = [];
  const raices = (ctx.examenes || []).filter((x) => x.modulo === mod.codigo && !x.modeloDe);
  for (const ex of raices) {
    const ids = new Set((ctx.examenes || []).filter((y) => y.id === ex.id || y.modeloDe === ex.id).map((y) => y.id));
    const cals = (ctx.calificaciones || []).filter((c) => c.examen && ids.has(c.examen));
    const corr = (ctx.correcciones || []).find((c) => c.examen === ex.id);
    const hojas = Object.values(corr?.filas || {}).filter((f) => f.respuestas).length;
    const titulo = ex.titulo || 'Examen';
    const evEx = Number(ex.ev);
    if (ex.clase && ex.clase !== 'parcial') { if (evEx === Number(ev)) out.push({ titulo, motivo: 'es de recuperación o final: no entra en la nota de la evaluación (cuenta en la nota final)' }); continue; }
    if (evEx > 0 && evEx !== Number(ev)) continue;
    if (!hojas && !cals.some((c) => Object.values(c.filas || {}).some((f) => aNumero(f.examen) !== null))) { out.push({ titulo, motivo: 'todavía no tiene tablillas corregidas guardadas (en la corrección, «Leer hojas» y después «Guardar estas hojas»)' }); continue; }
    if (!cals.length) { out.push({ titulo, motivo: 'tiene tablillas pero no su calificación: abre la corrección y pulsa «Ver las notas del examen teórico»' }); continue; }
    if (cals.some((c) => c.instrumento !== 'PE')) out.push({ titulo, motivo: 'su calificación no está como prueba escrita' });
    if (cals.some((c) => c.modulo !== mod.codigo)) out.push({ titulo, motivo: 'su calificación es de otro módulo' });
  }
  return out;
}

function partePracticas(mod, ev, clave, ctx) {
  const items = [];
  const todos = ctx.modulos?.length ? ctx.modulos : [mod];
  const comunes = modulosComunes(mod.codigo, todos);
  for (const p of ctx.practicas || []) {
    if (!practicaEnEv(p, mod, ev, todos)) continue;
    const ces = (p.ces || []).filter((x) => comunes.includes(x.modulo)).map((x) => (x.modulo === mod.codigo ? x.codigo : `${x.modulo} ${x.codigo}`));
    const f = p.filas?.[clave];
    const d = valorPractica(f);
    items.push({ id: p.id, tipo: 'practica', fecha: p.fecha, titulo: 'Práctica', ces, valor: d ? d.valor : null, peso: d ? d.peso : 0, motivo: d ? d.motivo : 'Sin nota', prof: d?.prof ?? null, enc: d?.enc ?? null, comentario: f?.comentario || '' });
  }
  const instrumentos = conCifeafarm(mod, ev) ? ['TP', 'OD'] : ['TP', 'OD', 'USO'];
  for (const c of ctx.calificaciones || []) {
    if (!instrumentos.includes(c.instrumento) || c.modulo !== mod.codigo || !tocaEv(mod, c.ces, ev)) continue;
    if (c.instrumento === 'USO' && c.ev && Number(c.ev) !== Number(ev)) continue;
    const v = notaDeCalificacion(c, clave);
    items.push({ id: c.id, tipo: 'calificacion', fecha: c.fecha, titulo: c.titulo || INSTRUMENTOS[c.instrumento], instrumento: c.instrumento, ces: c.ces || [], valor: v, peso: v === null ? 0 : 1, motivo: INSTRUMENTOS[c.instrumento], comentario: c.filas?.[clave]?.comentario || '' });
  }
  items.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return { items, calculada: mediaPonderada(items.filter((x) => x.valor !== null && x.peso).map((x) => [x.valor, x.peso])) };
}

function parteLibreta(mod, ev, clave, ctx) {
  const l = (ctx.libretas || []).find((x) => x.grupo === mod.grupo && Number(x.ev) === Number(ev));
  const fila = l?.filas?.[clave];
  const apartados = ctx.apartadosLibreta || [];
  const noEntregada = fila?.entregada === false;
  return {
    items: apartados.map((a, i) => ({ nombre: a.nombre || `Apartado ${i + 1}`, peso: a.peso, valor: aNumero(fila?.apartados?.[i]) })),
    entregada: fila?.entregada ?? null,
    noEntregada,
    comentario: fila?.comentario || '',
    calculada: noEntregada ? 0 : notaLibreta(fila, apartados),
  };
}

// Uso de CIFEAFARM de la evaluación (la calificación guarda su evaluación en «ev»). Común a los módulos que comparten prácticas.
function parteCifeafarm(mod, ev, clave, ctx) {
  const comunes = modulosComunes(mod.codigo, ctx.modulos?.length ? ctx.modulos : [mod]);
  const items = (ctx.calificaciones || [])
    .filter((c) => c.instrumento === 'USO' && Number(c.ev) === Number(ev) && comunes.includes(c.modulo))
    .map((c) => ({ id: c.id, fecha: c.fecha, titulo: c.titulo || INSTRUMENTOS.USO, valor: notaDeCalificacion(c, clave), comentario: c.filas?.[clave]?.comentario || '' }));
  return { items, calculada: media(items.map((x) => x.valor).filter((x) => x !== null)) };
}

function parteActitud(mod, ev, clave, ctx) {
  return { items: [], faltasEv: faltasDe(mod, ev, clave, ctx), faltas: faltasHasta(mod, ev, clave, ctx), calculada: null };
}

// Total de los apartados: media ponderada de los que tienen nota (si falta alguno, es provisional).
function totalPartes(partes) {
  const con = partes.filter((p) => p.valor !== null);
  const completa = con.length === partes.length;
  let real = null;
  let boletin = null;
  if (con.length) {
    const w = con.reduce((s, p) => s + p.peso, 0);
    real = dosDecimales(Math.max(0, Math.min(10, con.reduce((s, p) => s + p.valor * p.peso, 0) / w)));
    boletin = Math.max(1, redondear(real));
  }
  return { real, boletin, completa };
}

// Apartados cuya nota a mano es la misma en los módulos que comparten prácticas (1.º).
export const COMUNES = ['actitud', 'cifeafarm'];

export function notaApartados(mod, ev, clave, ctx) {
  const reg = registroApartados(mod, ev, ctx);
  const fila = reg?.filas?.[clave] || {};
  const calc = {
    examen: parteExamen(mod, ev, clave, ctx),
    practicas: partePracticas(mod, ev, clave, ctx),
    libreta: parteLibreta(mod, ev, clave, ctx),
    cifeafarm: parteCifeafarm(mod, ev, clave, ctx),
    actitud: parteActitud(mod, ev, clave, ctx),
  };
  // Actitud y CIFEAFARM comunes: si este módulo no tiene la nota puesta a mano, vale la de otro módulo que comparte con él.
  const filaComun = (id) => {
    if (aNumero(fila[id]?.nota) !== null) return fila[id];
    const todos = ctx.modulos?.length ? ctx.modulos : [mod];
    for (const cod of modulosComunes(mod.codigo, todos)) {
      if (cod === mod.codigo) continue;
      const otra = (ctx.apartados || []).find((x) => x.modulo === cod && Number(x.ev) === Number(ev))?.filas?.[clave]?.[id];
      if (otra && aNumero(otra.nota) !== null) return otra;
    }
    return fila[id];
  };
  const partes = partesDe(mod, ev).map((p) => {
    const c = calc[p.id];
    const fp = COMUNES.includes(p.id) ? filaComun(p.id) : fila[p.id];
    const m = aNumero(fp?.nota);
    const manual = m === null ? null : Math.max(0, Math.min(10, m));
    return { ...p, ...c, manual, valor: manual !== null ? manual : c.calculada, aclaracion: fp?.aclaracion || '' };
  });
  let { real, boletin, completa } = totalPartes(partes);
  const faltas = faltasHasta(mod, ev, clave, ctx);
  const perdidaEC = faltas.supera;
  const lib = partes.find((p) => p.id === 'libreta');
  // Libreta imprescindible: sin entregarla, esa evaluación no tiene nota (NE, suspensa) hasta que la presente.
  const sinLibreta = !!mod.libretaImprescindible && lib.noEntregada;
  if (sinLibreta) { real = null; boletin = null; }
  return {
    ev: Number(ev), partes, real, boletin, completa, faltas, perdidaEC, sinLibreta,
    boletinTexto: perdidaEC || sinLibreta ? 'NE' : (boletin === null ? '—' : String(boletin)),
  };
}

// ---------- Nota final por apartados (para comparar con la de RA) ----------
// Cada evaluación con sus apartados; la final es la media de las evaluaciones, redondeada, mínimo 1.
// Recuperación: el examen de recuperación de una evaluación (o la final) sustituye al examen de esa evaluación
// si lo tenía suspenso; el examen práctico final sustituye a las prácticas de las evaluaciones que tenía suspensas.
// Se puede poner a mano en la ficha de nota final (sustituye siempre). Sin libreta en una evaluación: sin nota final.
const suspensa = (v) => v === null || v < 5;
function recuperacionesAuto(mod, clave, ctx) {
  const examen = {};
  let practico = null;
  const pe = [];
  for (const c of ctx.calificaciones || []) {
    if (c.modulo !== mod.codigo) continue;
    if (c.instrumento === 'EXP') { const v = notaDeCalificacion(c, clave); if (v !== null) practico = { valor: v, fecha: c.fecha, titulo: c.titulo || INSTRUMENTOS.EXP }; continue; }
    if (c.instrumento !== 'PE' || !c.examen) continue;
    const ex = (ctx.examenes || []).find((x) => x.id === c.examen);
    if (!ex || !ex.clase || ex.clase === 'parcial') continue;
    const v = notaDeCalificacion(c, clave);
    if (v !== null) pe.push({ ex, v, fecha: c.fecha || '', titulo: c.titulo || TIPOS_REC[ex.clase] });
  }
  pe.sort((a, b) => a.fecha.localeCompare(b.fecha)); // la más reciente manda
  for (const { ex, v, fecha, titulo } of pe) {
    const evs = ex.clase === 'recuperacion' ? [Number(ex.ev)] : Array.from({ length: mod.evaluaciones }, (_, i) => i + 1);
    for (const e of evs) examen[e] = { valor: v, fecha, titulo, todas: ex.clase !== 'recuperacion' };
  }
  return { examen, practico };
}
const TIPOS_REC = { recuperacion: 'Recuperación', final: 'Final ordinaria', extraordinaria: '2.ª final ordinaria' };

export function notaFinalApartados(mod, clave, ctx) {
  const fila = finalDe(mod, ctx)?.filas?.[clave] || {};
  const auto = recuperacionesAuto(mod, clave, ctx);
  const evs = Array.from({ length: mod.evaluaciones }, (_, i) => {
    const ev = i + 1;
    const ap = notaApartados(mod, ev, clave, ctx);
    const mano = fila.recAp?.[ev] || {};
    const partes = ap.partes.map((p) => {
      let rec = null;
      if (p.id === 'examen' || p.id === 'practicas') {
        const m = aNumero(mano[p.id]);
        if (m !== null) rec = { valor: Math.max(0, Math.min(10, m)), origen: 'Puesta a mano' };
        else if (p.id === 'examen' && auto.examen[ev] && suspensa(p.valor)) rec = { valor: auto.examen[ev].valor, origen: `${auto.examen[ev].titulo} (${auto.examen[ev].fecha})` };
        else if (p.id === 'practicas' && auto.practico && suspensa(p.valor)) rec = { valor: auto.practico.valor, origen: `${auto.practico.titulo} (${auto.practico.fecha})` };
      }
      return { id: p.id, nombre: p.nombre, peso: p.peso, original: p.valor, rec, valor: rec ? rec.valor : p.valor };
    });
    const t = totalPartes(partes);
    const recuperada = partes.some((p) => p.rec);
    return { ev, partes, real: ap.sinLibreta ? null : t.real, completa: t.completa, sinLibreta: ap.sinLibreta, recuperada, original: ap.real };
  });
  const faltas = faltasHasta(mod, mod.evaluaciones, clave, ctx);
  const sinLibreta = evs.filter((e) => e.sinLibreta).map((e) => e.ev);
  const completa = evs.every((e) => e.real !== null && e.completa);
  let real = null;
  let boletin = null;
  if (!sinLibreta.length && evs.every((e) => e.real !== null)) {
    real = dosDecimales(evs.reduce((s, e) => s + e.real, 0) / evs.length);
    boletin = Math.max(1, redondear(real));
  }
  return {
    evs, real, boletin, completa, sinLibreta, perdidaEC: faltas.supera,
    boletinTexto: faltas.supera ? 'NE' : sinLibreta.length ? 'Sin libreta' : (boletin === null ? '—' : String(boletin)),
  };
}

// Las dos notas de la evaluación y la que va al boletín según lo que haya elegido Luis.
export function notaBoletin(mod, ev, clave, ctx) {
  const ce = notaEvaluacion(mod, ev, clave, ctx);
  const ap = notaApartados(mod, ev, clave, ctx);
  const modelo = modeloBoletin(mod, ev, ctx);
  const e = modelo === 'apartados' ? ap : ce;
  return { modelo, ce, ap, real: e.real, boletin: e.boletin, boletinTexto: e.boletinTexto, completa: e.completa, perdidaEC: e.perdidaEC };
}

// ---------- Nota final del módulo ----------
// RA definitivo = recuperación si la hay (sustituye, sin tope) o la nota del RA.
// FC real = Σ(RA definitivo × peso) + ajuste de actitud final, que pone el profesor a mano (−1 a +1).
// FC boletín = FC real redondeada, mínimo 1; máximo 4 si algún RA definitivo < 5.
// Nota final = 0,8 × FC real + 0,2 × FE, redondeada, con los casos del apartado 9.3 (A-F) de las tablas.

export const CASOS = {
  general: 'General',
  A: 'A · FE = 4',
  B: 'B · FE < 4: consultar al tutor',
  C: 'C · FC ≤ 3: recupera centro',
  D: 'D · FC = 4: comprobar RA',
  E: 'E · Exento de FE',
  F: 'F · No cursa la FE',
  revisar: 'Revisar: exento con FC < 5',
  faltaFE: 'Falta la nota de empresa',
};

export function finalDe(mod, ctx) {
  return (ctx.finales || []).find((x) => x.modulo === mod.codigo);
}

export function notaFinal(mod, clave, ctx) {
  const reg = finalDe(mod, ctx);
  const fila = reg?.filas?.[clave] || {};
  const rec = fila.rec || {};
  const ras = mod.ra.map((r) => {
    const nr = notaRA(mod, r, clave, ctx);
    const original = nr.sinLibreta ? null : nr.valor; // sin libreta, ese RA queda pendiente hasta que la entregue o recupere
    const recuperacion = aNumero(rec[r.codigo]);
    return { codigo: r.codigo, peso: r.peso, ev: r.ev, original, recuperacion, def: recuperacion !== null ? recuperacion : original };
  });
  const completa = ras.every((r) => r.def !== null);
  const recuperados = ras.filter((r) => r.recuperacion !== null).length;
  const raBajo = ras.some((r) => r.def !== null && r.def < 5);
  const ajusteEv = Array.from({ length: mod.evaluaciones }, (_, i) => ajusteDe(mod, i + 1, clave, ctx));
  const aj = aNumero(fila.ajuste);
  const ajusteFinal = aj === null ? 0 : Math.max(-1, Math.min(1, aj));

  let fcReal = null;
  let fcBoletin = null;
  if (completa) {
    fcReal = dosDecimales(Math.max(0, Math.min(10, ras.reduce((s, r) => s + r.def * r.peso, 0) + ajusteFinal)));
    fcBoletin = Math.max(1, redondear(fcReal));
    if (raBajo) fcBoletin = Math.min(4, fcBoletin);
  }

  const feTexto = fila.fe ?? '';
  const fe = feTexto === 'exento' || feTexto === 'nocursa' ? feTexto : aNumero(feTexto);
  let caso = null;
  let propuesta = null;
  if (fcBoletin !== null) {
    const mezcla = (tope) => {
      const v = redondear(mod.pesoFC * fcReal + mod.pesoFE * fe);
      return Math.max(1, tope ? Math.min(tope, v) : v);
    };
    if (fe === 'nocursa') { caso = 'F'; propuesta = 'NE'; }
    else if (fe === 'exento') { if (fcBoletin >= 5) { caso = 'E'; propuesta = fcBoletin; } else caso = 'revisar'; }
    else if (fe === null) caso = 'faltaFE';
    else if (fcBoletin <= 3) { caso = 'C'; propuesta = mezcla(4); }
    else if (fcBoletin === 4) { caso = 'D'; propuesta = mezcla(5); }
    else if (fe >= 5) { caso = 'general'; propuesta = mezcla(); }
    else if (fe === 4) { caso = 'A'; propuesta = mezcla(); }
    else { caso = 'B'; propuesta = mezcla(); }
  }
  const consignada = fila.consignada === undefined || fila.consignada === '' ? null : fila.consignada;
  const notaParaMH = consignada !== null ? aNumero(consignada) : (typeof propuesta === 'number' ? propuesta : null);
  const mediaRA = completa ? ras.reduce((s, r) => s + r.def, 0) / ras.length : null;
  return {
    ras, completa, recuperados, raBajo, ajusteFinal, ajusteEv, fcReal, fcBoletin, fe, caso, casoTexto: caso ? CASOS[caso] : '',
    propuesta, consignada, candidatoMH: notaParaMH === 10 && recuperados === 0, mediaRA,
  };
}

// Contexto a partir de los registros guardados.
export function contexto(porTipo, listas) {
  return {
    modulos: porTipo('modulo'),
    practicas: porTipo('practica'),
    // La calificación de un examen de la app es siempre el examen teórico (prueba escrita), aunque se cambiara el instrumento a mano.
    calificaciones: porTipo('calificacion').map((c) => (c.examen && c.instrumento !== 'PE' ? { ...c, instrumento: 'PE', notaUnica: true } : c)),
    libretas: porTipo('libreta'),
    ajustes: porTipo('ajuste'),
    faltas: porTipo('faltas'),
    finales: porTipo('final'),
    apartados: porTipo('apartados'),
    examenes: porTipo('examen'),
    correcciones: porTipo('correccion'),
    apartadosLibreta: listas?.libretaApartados || [
      { peso: 0.25 }, { peso: 0.25 }, { peso: 0.25 }, { peso: 0.25 },
    ],
  };
}
