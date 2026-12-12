import { readFileSync } from 'node:fs';
import * as X from '../js/examen-nucleo.js';
const P = JSON.parse(readFileSync(new URL('../datos/programacion-2026-2027.json', import.meta.url)));
const m79 = P.modulos.find((m) => m.codigo === '1279');
let fallos = 0;
const ok = (n, a, b) => { const r = JSON.stringify(a) === JSON.stringify(b); if (!r) fallos++; console.log(`${r ? '✔' : '✘'} ${n}${r ? '' : `\n   obtenido ${JSON.stringify(a)}\n   esperado ${JSON.stringify(b)}`}`); };
const pe1 = m79.ce.filter((c) => c.instrumento === 'PE' && c.ev === 1).map((c) => c.codigo);
ok('alcance 1279 1.ª ev: sus CE PE', X.cesObjetivo(m79, { clase: 'parcial', ev: 1 }).map((c) => c.codigo), pe1);
ok('final: todos los CE PE', X.cesObjetivo(m79, { clase: 'final', ev: 2 }).length, m79.ce.filter((c) => c.instrumento === 'PE').length);
ok('elegidos a mano', X.cesObjetivo(m79, { clase: 'parcial', ev: 1, cesObjetivo: ['1.a'] }).map((c) => c.codigo), ['1.a']);
const T = (ce, correcta = 0) => ({ tipo: 'test', enunciado: 'P', opciones: ['a', 'b', 'c', 'd'], correcta, ce, nivel: 2 });
const Dz = (ce) => ({ tipo: 'desarrollo', enunciado: 'D', ideasClave: ['x'], ce, nivel: 3 });
const otroCE = m79.ce.find((c) => c.instrumento !== 'PE').codigo;
const ex = { clase: 'parcial', ev: 1, preguntas: [T(pe1[0]), T(pe1[0]), T(otroCE), Dz(pe1[1])] };
const c = X.cobertura(m79, ex);
ok('cubiertos', c.cubiertos.map((x) => [x.codigo, x.preguntas]), [[pe1[0], [1, 2]], [pe1[1], [4]]]);
ok('no cubiertos', c.noCubiertos.map((x) => x.codigo), pe1.slice(2));
ok('CE de otro instrumento: no está fuera, Claude elige por el material', c.fuera.map((x) => x.n), []);
ok('CE preguntados, con su evaluación', c.usados.map((x) => [x.codigo, x.ev]), m79.ce.filter((x) => [pe1[0], pe1[1], otroCE].includes(x.codigo)).map((x) => [x.codigo, x.ev]));
ok('la nota del examen va a los CE PE de su evaluación', c.cesNota.map((x) => x.codigo), pe1);
ok('pregunta de otro instrumento de la misma evaluación: no es de otra evaluación', c.porPregunta[2].otraEv, m79.ce.find((x) => x.codigo === otroCE).ev !== 1);
const pe2 = m79.ce.find((x) => x.instrumento === 'PE' && x.ev === 2).codigo;
const cEv2 = X.cobertura(m79, { clase: 'parcial', ev: 2, preguntas: [T(pe1[0]), T(pe2), T(pe1[1])] });
ok('examen de 2.ª con CE de la 1.ª: sale con su evaluación, sin errores', [cEv2.fuera.length, cEv2.porPregunta[0].ev], [0, 1]);
ok('aviso: CE y preguntas de otras evaluaciones', [cEv2.otrasEv.ces.map((x) => x.codigo), cEv2.otrasEv.preguntas.map((q) => q.n)], [[pe1[0], pe1[1]], [1, 3]]);
ok('examen de 2.ª: la nota va a los CE PE de la 2.ª', cEv2.cesNota.every((x) => x.ev === 2 && x.instrumento === 'PE'), true);
ok('final: ninguna pregunta es de otra evaluación', X.cobertura(m79, { clase: 'final', ev: 2, preguntas: [T(pe1[0]), T(pe2)] }).otrasEv.preguntas.length, 0);
ok('final: la nota va a los PE de todas', X.cobertura(m79, { clase: 'final', ev: 2, preguntas: [] }).cesNota.length, m79.ce.filter((x) => x.instrumento === 'PE').length);
const cMano = X.cobertura(m79, { clase: 'parcial', ev: 1, cesObjetivo: [pe1[0]], preguntas: [T(pe1[0]), T(otroCE), T('9.z')] });
ok('a mano: fuera lo no elegido y lo que no existe', cMano.fuera.map((x) => x.n), [2, 3]);
ok('lista vacía = los elige Claude', X.cesAMano({ cesObjetivo: [] }), false);
ok('CE inexistente: fuera', X.cobertura(m79, { clase: 'parcial', ev: 1, preguntas: [T('9.z')] }).fuera.map((x) => x.motivo), ['CE que no existe en el módulo']);
ok('RA de cada pregunta', c.porPregunta[0].ra, m79.ce.find((x) => x.codigo === pe1[0]).ra);
// Puntuación
const ex2 = { puntosTest: 6, penaliza: 3, preguntas: [...Array(12)].map(() => T('1.a', 1)).concat([Dz('1.a'), Dz('1.a')]) };
const pt = X.puntuacion(ex2);
ok('test 12 preguntas: 0,5 cada una', pt.porTest, 0.5);
ok('error resta 1/3', Math.round(pt.resta * 1000) / 1000, 0.167);
ok('desarrollo: 2 puntos cada una', pt.puntosDes, [2, 2]);
ok('total 10', pt.total, 10);
const resp = [1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, null, true, false];
ok('nota: 8 bien, 3 mal, 1 en blanco, 1 desarrollo bien = 4 − 0,5 + 2', X.notaTablilla(ex2, resp), 5.5);
ok('nunca negativa', X.notaTablilla({ puntosTest: 10, preguntas: [T('1.a', 1)] }, [0]), 0);
ok('solo test: vale 10', X.puntuacion({ preguntas: [T('1.a')] }).puntosTest, 10);
// Importación
const texto = 'Aquí tienes:\n```json\n' + JSON.stringify({ diaclashom: 'examen', version: 1, preguntas: [Dz(pe1[0]), T(pe1[1], 2)] }) + '\n```';
const imp = X.leerImportacion(texto);
const r = X.aplicarImportacion({ preguntas: [] }, imp, m79);
ok('importa y pone el test primero', r.preguntas.map((p) => p.tipo), ['test', 'desarrollo']);
ok('rellena el RA desde el CE', r.preguntas[0].ra, m79.ce.find((x) => x.codigo === pe1[1]).ra);
const r2 = X.aplicarImportacion({ preguntas: r.preguntas }, { preguntas: [{ ...T(pe1[2], 3), n: 1 }] }, m79);
ok('con «n» sustituye esa pregunta', [r2.cambiadas, r2.preguntas[0].opciones[r2.preguntas[0].correcta], r2.preguntas.length], [1, 'd', 2]);
let err = '';
try { X.aplicarImportacion({ preguntas: [] }, { preguntas: [{ tipo: 'test', enunciado: 'x', opciones: ['a', 'b'], correcta: 5, ce: 'zz' }] }, m79); } catch (e) { err = e.message; }
ok('rechaza preguntas mal hechas', err.includes('4 opciones') && err.includes('correcta') && err.includes('no existe'), true);
let err2 = '';
try { X.leerImportacion('hola'); } catch (e) { err2 = e.message; }
ok('texto sin examen', err2.startsWith('No encuentro'), true);
// Correctas sin patrón
const patron = (sec) => sec.some((v, i) => i >= 2 && ((sec[i - 2] === sec[i - 1] && sec[i - 1] === v) || (sec[i - 1] - sec[i - 2] === 1 && v - sec[i - 1] === 1) || (sec[i - 2] - sec[i - 1] === 1 && sec[i - 1] - v === 1)));
let conPatron = 0; let desequilibrio = 0;
for (let k = 0; k < 300; k++) {
  const sec = X.secuenciaSinPatron(20);
  if (patron(sec)) conPatron++;
  const cuenta = [0, 1, 2, 3].map((l) => sec.filter((v) => v === l).length);
  if (Math.max(...cuenta) - Math.min(...cuenta) > 1) desequilibrio++;
}
ok('300 exámenes de 20: ninguno con tres iguales seguidas ni escaleras', conPatron, 0);
ok('las cuatro letras casi igual de usadas', desequilibrio, 0);
const enOrden = [...Array(12)].map((_, i) => ({ tipo: 'test', enunciado: `P${i}`, opciones: ['buena', 'mala1', 'mala2', 'mala3'], correcta: 0, ce: pe1[0] }));
const imp2 = X.aplicarImportacion({ preguntas: [] }, { preguntas: enOrden }, m79);
ok('al importar, la correcta sigue siendo la misma opción', imp2.preguntas.every((q) => q.opciones[q.correcta] === 'buena'), true);
ok('al importar, ya no van todas en la A', new Set(imp2.preguntas.map((q) => q.correcta)).size > 1, true);
ok('al importar, sin patrón', patron(imp2.preguntas.map((q) => q.correcta)), false);
const conTodas = { tipo: 'test', enunciado: 'x', opciones: ['a', 'b', 'c', 'Todas las anteriores son correctas'], correcta: 3, ce: pe1[0] };
ok('«todas las anteriores» no se mueve', X.aplicarImportacion({ preguntas: [] }, { preguntas: [conTodas] }, m79).preguntas[0].opciones[3], 'Todas las anteriores son correctas');
const previas = imp2.preguntas.map((q) => ({ ...q }));
const cambio = X.aplicarImportacion({ preguntas: previas }, { preguntas: [{ ...enOrden[0], n: 4, enunciado: 'nueva' }] }, m79);
ok('al sustituir una, las demás no se tocan', cambio.preguntas.filter((_, i) => i !== 3).map((q) => q.opciones.join()), previas.filter((_, i) => i !== 3).map((q) => q.opciones.join()));

ok('«días anteriores» no deja fija la pregunta', X.opcionesFijas({ opciones: ['Sin IDTB en los 42 días anteriores', 'b', 'c', 'd'] }), false);
ok('«Ninguna de las anteriores» sí', X.opcionesFijas({ opciones: ['a', 'b', 'c', 'Ninguna de las anteriores'] }), true);
ok('«Ambas son correctas» sí', X.opcionesFijas({ opciones: ['a', 'b', 'c', 'Ambas son correctas'] }), true);
let malos80 = 0; let des80 = 0;
for (let k = 0; k < 300; k++) { const sq = X.secuenciaSinPatron(80); if (patron(sq)) malos80++; const c = [0, 1, 2, 3].map((l) => sq.filter((v) => v === l).length); if (Math.max(...c) - Math.min(...c) > 1) des80++; }
ok('300 exámenes de 80: ninguno con patrón', malos80, 0);
ok('300 exámenes de 80: letras repartidas', des80, 0);
let malos7 = 0; for (let k = 0; k < 300; k++) if (patron(X.secuenciaSinPatron(7))) malos7++;
ok('exámenes cortos (7): sin patrón', malos7, 0);
// Solo test: sobre 10 con la fórmula, aunque el examen tenga guardados otros puntos
const soloTest = { puntosTest: 6, penaliza: 3, preguntas: [...Array(80)].map(() => T('1.a', 0)) };
ok('solo test: vale 10 aunque ponga 6', X.puntuacion(soloTest).puntosTest, 10);
const resp80 = [...Array(80)].map((_, i) => (i < 50 ? 0 : i < 65 ? 1 : null)); // 50 bien, 15 mal, 15 en blanco
ok('fórmula (A − E/3) × 10 / N: (50 − 5) × 10 / 80 = 5,63', X.notaTablilla(soloTest, resp80), Math.round((50 - 15 / 3) * 10 / 80 * 100) / 100);
ok('fórmula en texto', X.formulaTest(soloTest), 'Nota del test = (A − E/3) × 10 / 80   (A = aciertos, E = errores; en blanco no cuentan)');
const mixto = { puntosTest: 7, puntosDesarrollo: 3, penaliza: 3, preguntas: [...Array(40)].map(() => T('1.a', 0)).concat([Dz('1.a'), Dz('1.a'), Dz('1.a')]) };
const ptm = X.puntuacion(mixto);
ok('test 7 y desarrollo 3 que dice Luis', [ptm.puntosTest, ptm.puntosDes.map((v) => Math.round(v * 100) / 100), ptm.total], [7, [1, 1, 1], 10]);
ok('fórmula con 7 puntos', X.formulaTest(mixto).startsWith('Nota del test = (A − E/3) × 7 / 40'), true);
// Modelo B
const A40 = [...Array(40)].map((_, i) => ({ tipo: 'test', enunciado: `P${i}`, opciones: [`buena${i}`, 'm1', 'm2', 'm3'], correcta: 0, ce: '1.a' })).concat([Dz('1.a'), { ...Dz('1.d'), enunciado: 'D2' }]);
const B = X.prepararModelo(A40);
ok('modelo B: mismas preguntas', B.map((q) => q.enunciado).sort(), A40.map((q) => q.enunciado).sort());
ok('modelo B: otro orden', B.slice(0, 40).map((q) => q.enunciado).join() !== A40.slice(0, 40).map((q) => q.enunciado).join(), true);
ok('modelo B: la correcta sigue siendo la buena', B.filter((q) => q.tipo === 'test').every((q) => q.opciones[q.correcta] === `buena${q.enunciado.slice(1)}`), true);
ok('modelo B: test primero y desarrollo al final', B.slice(40).every((q) => q.tipo === 'desarrollo'), true);
ok('modelo B: sin patrón', patron(B.filter((q) => q.tipo === 'test').map((q) => q.correcta)), false);
ok('modelo B: no toca el A', A40[0].correcta, 0);
ok('letras de modelo', [X.siguienteLetra([]), X.siguienteLetra(['B']), X.siguienteLetra(['B', 'C'])], ['B', 'C', 'D']);
// Fuentes
ok('la fuente se conserva al importar', X.normalizarPregunta({ ...T('1.a'), fuente: '  UT1, apartado 1.2 ' }, m79).fuente, 'UT1, apartado 1.2');
ok('sin fuente no se añade el campo', 'fuente' in X.normalizarPregunta(T('1.a'), m79), false);
const EF = { preguntas: [
  { ...T('1.a'), enunciado: '¿Qué indica la IDTB en bovino?' },
  { ...T('1.a'), enunciado: 'Plazo de supresión de la leche tras un tratamiento' },
  { ...T('1.a'), enunciado: 'Función del veterinario de la ADS en el programa sanitario' },
] };
const RF = X.aplicarFuentes(EF, [
  { n: 1, enunciado: '¿Qué indica la IDTB en bovino?', fuente: 'UT1, 1.2.2' },                     // número y enunciado coinciden
  { n: 3, enunciado: 'Plazo de supresión de la leche tras un tratamiento', fuente: 'UT2, 2.4' },   // se movió: va por enunciado
  { n: 9, enunciado: 'Funcion del veterinario de la ADS en el programa sanitario.', fuente: 'UT0, 3' }, // retocada (tilde, punto)
  { n: 7, enunciado: 'Pregunta que ya no está en el examen', fuente: 'UT9' },
]);
ok('fuentes: puestas por número, enunciado o casi igual', RF.preguntas.map((q) => q.fuente), ['UT1, 1.2.2', 'UT2, 2.4', 'UT0, 3']);
ok('fuentes: avisa de las que no encuentra', [RF.puestas, RF.sinEncontrar], [3, [7]]);
ok('fuentes: no toca el examen original', 'fuente' in EF.preguntas[0], false);
ok('leer importación de fuentes', X.leerImportacion('```json\n{"diaclashom":"examen","fuentes":[{"n":1,"fuente":"x"}]}\n```').fuentes.length, 1);
// ---------- Corrección de tablillas (10-12-2026) ----------
{
  const T = (c) => ({ tipo: 'test', correcta: c });
  const ex80 = { preguntas: Array.from({ length: 80 }, (_, i) => T(i % 4)) };
  const todas = Array.from({ length: 80 }, (_, i) => 'ABCD'[i % 4]).join('');
  ok('tablilla perfecta: 10', X.corregirHoja(ex80, todas).nota, 10);
  // 60 aciertos, 15 fallos, 5 en blanco: (60 − 15/3) × 10 / 80 = 6,875 → 6,88
  const r = todas.split('');
  for (let i = 60; i < 75; i++) r[i] = r[i] === 'A' ? 'B' : 'A';
  for (let i = 75; i < 80; i++) r[i] = '-';
  const h = X.corregirHoja(ex80, r.join(''));
  ok('60 A, 15 E, 5 en blanco', [h.aciertos, h.fallos, h.blancos, h.n], [60, 15, 5, 80]);
  ok('nota con la fórmula (A − E/3) × 10 / N', h.nota, 6.88);
  ok('números de las preguntas en blanco', h.blanco, [76, 77, 78, 79, 80]);
  ok('nunca baja de 0', X.corregirHoja(ex80, 'B'.repeat(80)).nota, 0);
  const d = X.corregirHoja(ex80, todas.slice(0, 10) + '?' + todas.slice(11));
  ok('dudosa: cuenta en blanco y se avisa', [d.blancos, d.dudosas], [1, [11]]);
  ok('faltan letras: se avisa', X.corregirHoja(ex80, todas.slice(0, 78)).faltan, 2);
  ok('minúsculas y espacios valen', X.corregirHoja({ preguntas: [T(0), T(1)] }, 'a b').aciertos, 2);
  // test + desarrollo: 6 puntos test (4 preguntas) + 4 de desarrollo
  const exD = { puntosTest: 6, puntosDesarrollo: 4, preguntas: [T(0), T(1), T(2), T(3), { tipo: 'desarrollo' }] };
  ok('test y desarrollo: 3 aciertos 1 fallo = (3 − 1/3) × 6/4 = 4; + 2,5 de desarrollo', X.corregirHoja(exD, 'ABCA', 2.5).nota, 6.5);
  ok('desarrollo pendiente se avisa', X.corregirHoja(exD, 'ABCD').desarrolloPendiente, true);
  const L = X.leerTablillas('Aquí tienes:\n```json\n{"diaclashom":"tablillas","examen":"e1","hojas":[{"nombre":"Ana López","modelo":"b","respuestas":"AB-?"},{"nombre":"Luis","respuestas":["A",null,"c"]}]}\n```');
  ok('leer tablillas', L.hojas.map((x) => [x.modelo, x.respuestas]), [['B', 'AB-?'], ['A', 'A-C']]);
  const lista = [{ clave: 'K1', palabras: ['Ana María', 'López', 'García'] }, { clave: 'K2', palabras: ['Ana', 'Pérez', 'Ruiz'] }, { clave: 'K3', palabras: ['Luis', 'López', 'Sáez'] }];
  ok('empareja por dos palabras, sin acentos', X.emparejarNombre('ana lopez', lista), 'K1');
  ok('si hay empate no empareja', X.emparejarNombre('Ana', lista), null);
  ok('apellidos con tilde', X.emparejarNombre('Luis Lopez Saez', lista), 'K3');
}

{
  const T = (c) => ({ tipo: 'test', correcta: c });
  const ex12 = { preguntas: [0,1,2,3,0,1,2,3,0,1,2,3].map(T) };
  ok('plantilla de soluciones de 10 en 10', X.plantillaSoluciones(ex12), '1-10 ABCDABCDAB · 11-12 CD');
  const L = X.leerTablillas('{"diaclashom":"tablillas","hojas":[{"nombre":"Lopez","clave":"aluprigasa3","seguridad":"Media","respuestas":"AB"}]}');
  ok('lee la clave asignada y la seguridad', [L.hojas[0].clave, L.hojas[0].seguridad], ['ALUPRIGASA3', 'media']);
}

// Revisión después del examen: anular, cambiar la respuesta o dar dos por buenas
{
  const Q = (correcta, ops = ['vaca', 'oveja', 'cabra', 'cerda'], enun = 'Qué especie') => ({ tipo: 'test', enunciado: enun, opciones: [...ops], correcta, ce: '1.a' });
  const mk = () => ({ preguntas: [Q(0), Q(1), Q(2), Q(3), Q(0), Q(1)] }); // soluciones A B C D A B
  const e = mk();
  ok('sin revisar: 6 aciertos = 10', X.corregirHoja(e, 'ABCDAB').nota, 10);
  ok('sin revisar: 4 bien, 2 mal', X.corregirHoja(e, 'ABCDCC').nota, Math.round((4 - 2 / 3) * 10 / 6 * 100) / 100);
  X.revisarPregunta(e.preguntas[4], { validas: [], anulada: true, motivo: 'ambigua' }, '2026-12-12');
  let r = X.corregirHoja(e, 'ABCDCB');
  ok('anulada: no cuenta y N baja a 5 (5 bien de 5 = 10)', [r.nota, r.n, r.anuladas, r.fallos], [10, 5, [5], 0]);
  r = X.corregirHoja(e, 'ABCD-C');
  ok('anulada: 4 bien y 1 mal sobre 5', r.nota, Math.round((4 - 1 / 3) * 10 / 5 * 100) / 100);
  ok('fórmula de la portada sobre 5', X.formulaTest(e).includes('/ 5') && X.formulaTest(e).includes('1 anulada'), true);
  ok('plantilla con anulada', X.plantillaSoluciones(e), '1-6 ABCD*B');
  X.revisarPregunta(e.preguntas[5], { validas: [1, 2] }, '2026-12-12');
  ok('dos válidas: B y C cuentan como acierto', [X.corregirHoja(e, 'ABCD-B').nota, X.corregirHoja(e, 'ABCD-C').nota, X.corregirHoja(e, 'ABCD-D').nota < 10], [10, 10, true]);
  ok('dos válidas: texto y plantilla', [X.textoRevision(e.preguntas[5]), X.plantillaSoluciones(e)], ['válidas B/C (antes B)', '1-6 ABCD*(B/C)']);
  X.revisarPregunta(e.preguntas[0], { validas: [3] });
  ok('cambiar la respuesta: ahora vale D y no A', [X.corregirHoja(e, 'DBCD-B').aciertos, X.corregirHoja(e, 'ABCD-B').fallos, X.textoRevision(e.preguntas[0])], [5, 1, 'correcta D (antes A)']);
  X.revisarPregunta(e.preguntas[0], { validas: [0] });
  ok('volver a como estaba quita la revisión', [e.preguntas[0].correcta, e.preguntas[0].revision, e.preguntas[0].validas], [0, undefined, undefined]);
  X.revisarPregunta(e.preguntas[4], { validas: [0], anulada: false });
  ok('quitar la anulación', [e.preguntas[4].anulada, e.preguntas[4].revision], [undefined, undefined]);
  let err = '';
  try { X.revisarPregunta(e.preguntas[1], { validas: [] }); } catch (x) { err = x.message; }
  ok('sin respuestas válidas y sin anular: error', err.includes('al menos una'), true);
  // Equivalente en el otro modelo: por uid o por parecido del texto
  const A = { preguntas: [Q(0, ['La oxitocina', 'La prolactina', 'La progesterona', 'La FSH'], 'Qué hormona provoca la bajada de la leche'), Q(2, ['Calostro antes de 6 horas', 'Agua tibia', 'Leche maternizada a los 3 días', 'Nada'], 'Qué debe tomar el cordero recién nacido')] };
  const B = { preguntas: [Q(1, ['Nada', 'Calostro antes de 6 horas', 'Agua templada', 'Leche maternizada a los 3 días'], '¿Qué hay que darle al cordero nada más nacer?'), Q(3, ['La progesterona', 'La FSH', 'La prolactina', 'La oxitocina'], '¿Qué hormona es la responsable de la bajada de la leche?')] };
  const eq = X.preguntaEquivalente(A.preguntas[0], B);
  ok('equivalente por parecido (reordenada y reformulada)', [eq.indice, eq.seguridad], [1, 'alta']);
  ok('opciones equivalentes por su texto: A (oxitocina) → D; A+C → D+A', [X.opcionesEquivalentes(A.preguntas[0], [0], B.preguntas[1]), X.opcionesEquivalentes(A.preguntas[0], [0, 2], B.preguntas[1])], [[3], [3, 0]]);
  A.preguntas[1].uid = 'u1'; B.preguntas[0].uid = 'u1';
  ok('equivalente por identificador común', X.preguntaEquivalente(A.preguntas[1], B), { indice: 0, seguridad: 'id' });
  ok('reparto de modelo conserva el identificador', X.prepararModelo(A.preguntas, () => 0.3).map((q) => q.uid).sort(), [undefined, 'u1'].sort());
}

console.log(fallos ? `\n${fallos} FALLOS` : '\nTodas las pruebas correctas');
