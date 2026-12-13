import * as E from '../js/encargado.js';
import * as IE from '../js/informe-encargado.js';
let fallos = 0;
const ok = (n, a, b) => { const r = JSON.stringify(a) === JSON.stringify(b); if (!r) fallos++; console.log(`${r ? '✔' : '✘'} ${n}${r ? '' : `\n   obtenido ${JSON.stringify(a)}\n   esperado ${JSON.stringify(b)}`}`); };
const orden = ['A1', 'A2', 'A3', 'A4'];
const P = (filas) => ({ filas });
ok('empieza por el primero', E.turnoSiguiente(orden, [], {}).clave, 'A1');
ok('tras A1, A2', E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } })]).clave, 'A2');
ok('A2 no preparado y A3 lo hizo: toca A4', E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } }), P({ A2: { noPreparado: true }, A3: { rol: 'encargado' } })]).clave, 'A4');
ok('hoy A2 no viene preparado: sugiere A3', E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } })], { A2: { noPreparado: true } }).clave, 'A3');
ok('A2 falta justificada hoy: hoy A3, la próxima vuelve A2', [
  E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } })], { A2: { asiste: 'justificada' } }).clave,
  E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } }), P({ A2: { asiste: 'justificada' }, A3: { rol: 'encargado' } })]).clave,
], ['A3', 'A2']);
ok('falta sin justificar en su turno: pierde turno', E.turnoSiguiente(orden, [P({ A1: { rol: 'encargado' } }), P({ A2: { asiste: 'falta', pierdeTurno: true }, A3: { rol: 'encargado' } })]).clave, 'A4');
const vuelta1 = [P({ A1: { rol: 'encargado' } }), P({ A2: { noPreparado: true }, A3: { rol: 'encargado' } }), P({ A4: { rol: 'encargado' } })];
const t = E.turnoSiguiente(orden, vuelta1);
ok('da la vuelta: vuelve A1, vuelta 2', [t.clave, t.vuelta], ['A1', 2]);
ok('2.º al revés', E.turnoSiguiente([...orden].reverse(), []).clave, 'A4');
ok('falta sin turno hoy (no era su turno) solo lo salta hoy', E.turnoSiguiente(orden, [], { A1: { asiste: 'falta' } }).clave, 'A2');
ok('plazo 48 h desde el fin', E.plazoInforme('2026-10-22', '11:15').toString(), new Date(2026, 9, 24, 11, 15).toString());
ok('anteriores', E.anterioresA({ id: 'c', grupo: 'G1', fecha: '2026-10-22', creado: '2026-10-22T10' }, [
  { id: 'a', grupo: 'G1', fecha: '2026-10-20', creado: 'x' }, { id: 'b', grupo: 'G2', fecha: '2026-10-20' }, { id: 'd', grupo: 'G1', fecha: '2026-10-23' }, { id: 'c', grupo: 'G1', fecha: '2026-10-22' },
]).map((x) => x.id), ['a']);

// Informe del encargado leído por Claude (13-12-2026)
{
  const mods = [{ codigo: '1274', ce: [{ codigo: '2.d', instrumento: 'PP', ra: 'RA2', ut: 'UT2', ev: 1, texto: 'x' }, { codigo: '1.a', instrumento: 'PE', ra: 'RA1', ut: 'UT1', ev: 1, texto: 'y' }] }];
  const p = { id: 'pr1', grupo: 'G1', fecha: '2026-12-10', modulos: ['1274'], ces: [], filas: { A1: { rol: 'encargado', items: [8, 8, 8, 8, 8] }, A2: { valor: 6 }, A4: { asiste: 'justificada' } } };
  const alumnos = ['A1', 'A2', 'A3', 'A4'];
  const pet = IE.textoPeticion({ p, alumnos, encargado: 'A1', items: ['Entrega en tiempo y forma', 'Iniciativa', 'Objetividad', 'Organización', 'Relaciona'], modulos: mods });
  ok('petición: encargado, solo CE PP y el JSON', [pet.includes('Encargado: A1'), pet.includes('1274 2.d'), pet.includes('1.a'), pet.includes('"diaclashom":"informe-encargado"')], [true, true, false, true]);
  const r = IE.leerInforme('Aquí va: {"diaclashom":"informe-encargado","practica":"pr1","encargado":"a1","notas":{"a2":8,"A3":"7,5","A9":5,"A4":11},"faltas":{"A4":"justificada"},"items":[6,6,7,7,4],"motivos":["a","b","c","d","e"],"ces":[{"modulo":"1274","codigo":"2.d"},{"codigo":"1.a"}],"resumen":"Ecografías","anotaciones":"Una cerda cojea"}', { p, alumnos, modulos: mods });
  ok('lee notas (claves en minúscula y coma decimal) y descarta las que no valen', r.notas, { A2: 8, A3: 7.5 });
  ok('avisa de lo descartado', r.avisos.length, 3);
  ok('solo CE PP', r.ces, [{ modulo: '1274', codigo: '2.d' }]);
  IE.aplicarInforme(p, r);
  ok('aplica: E a los compañeros, ítems de Claude y no toca tu nota', [p.filas.A2.valorEnc, p.filas.A2.valor, p.filas.A3.valorEnc, p.filas.A1.itemsClaude.join(), p.filas.A1.items.join(), p.ces.length], [8, 6, 7.5, '6,6,7,7,4', '8,8,8,8,8', 1]);
  let err = '';
  try { IE.leerInforme('{"diaclashom":"informe-encargado","practica":"otra"}', { p, alumnos, modulos: mods }); } catch (e) { err = e.message; }
  ok('rechaza el informe de otra práctica', err.includes('otra práctica'), true);
  const p2 = { id: 'pr2', fecha: '2026-12-12', filas: { A2: { rol: 'encargado', items: [9, 9, 9, 9, 9] }, A1: { valor: 7, valorEnc: 9 }, A3: { asiste: 'falta' } } };
  const { cols, filas } = IE.matriz([p2, p], alumnos);
  ok('columnas por fecha con su encargado', cols.map((c) => c.encargado), ['A1', 'A2']);
  ok('A1: día de encargado (Claude 6, tú 8 → 7 ×2) y luego 7 y 9 → 8; media (7×2 + 8)/3', [filas[0].celdas[0].media, filas[0].celdas[0].marca, filas[0].celdas[1].media, Math.round(filas[0].media * 100) / 100], [7, 'encargado', 8, 7.33]);
  ok('A3: 7,5 del encargado sin tu nota, luego falta 0 → 3,75', [filas[2].celdas[0].media, filas[2].celdas[1].marca, filas[2].media], [7.5, 'falta', 3.75]);
  ok('A4: justificada = 5', [filas[3].celdas[0].marca, filas[3].media], ['justificada', 5]);
}
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodas las pruebas correctas');
