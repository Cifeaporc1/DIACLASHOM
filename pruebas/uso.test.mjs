import fs from 'node:fs';
// Pruebas del uso de CIFEAFARM. Ejecutar: node pruebas/uso.test.mjs
const U = await import('../js/uso.js');
const N = await import('../js/notas.js');
const P = JSON.parse(fs.readFileSync(new URL('../datos/programacion-2026-2027.json', import.meta.url), 'utf8'));
const C = JSON.parse(fs.readFileSync(new URL('../datos/calendario-horarios-2026-2027.json', import.meta.url), 'utf8'));
let fallos = 0;
const ok = (nombre, real, esperado) => { const b = JSON.stringify(real) === JSON.stringify(esperado); if (!b) fallos++; console.log(`${b ? 'OK  ' : 'MAL '} ${nombre} ${b ? '' : `→ ${JSON.stringify(real)} (esperado ${JSON.stringify(esperado)})`}`); };

// Nota (fórmula del 27-12-2026): 4 de entradas + 6 de registros sin corregir + 1 de extra, tope 10
// Objetivo por semana: 3 días y 6 registros, con tope semanal solo en los días. Rango de 4 semanas justas: 12 días y 24 registros.
const O = U.OBJETIVO, R4 = { desde: '2027-01-11', hasta: '2027-02-07' };
const F = (semanas, correcciones_hechas = 0) => ({ semanas: semanas.map(([dias, validos]) => ({ dias, validos })), correcciones_hechas });
const todas = (d, v) => [[d, v], [d, v], [d, v], [d, v]];
ok('objetivo de Luis', O, { dias: 3, registros: 6 });
ok('3 días y 6 registros cada semana: 10', U.propuesta(F(todas(3, 6)), O, R4), 10);
ok('entra y no registra: 4', U.propuesta(F(todas(3, 0)), O, R4), 4);
ok('registra 6 y entra 1 día por semana: 7,3', U.propuesta(F(todas(1, 6)), O, R4), 7.3);
ok('la mitad de los registros buenos: 7', U.propuesta(F(todas(3, 3)), O, R4), 7);
ok('todo en una semana (7 días, 24 registros): los registros compensan y los días no, 7', U.propuesta(F([[7, 24]]), O, R4), 7);
ok('12 registros una semana compensan otra vacía; los 7 días, no: 9', U.propuesta(F([[7, 12], [3, 6], [3, 6]]), O, R4), 9);
ok('los registros de más no pasan de 6 puntos', U.propuesta(F([[3, 100]]), O, R4), 7);
ok('extra: 4 correcciones, +0,4', U.propuesta(F(todas(3, 3), 4), O, R4), 7.4);
ok('el extra no pasa de 1', U.propuesta(F(todas(3, 3), 25), O, R4), 8);
ok('el total no pasa de 10', U.propuesta(F(todas(7, 30), 10), O, R4), 10);
ok('nada en CIFEAFARM: 0', U.propuesta(F([]), O, R4), 0);
ok('sin objetivo: sin nota', U.propuesta(F(todas(3, 6)), { dias: 3 }, R4), null);
ok('fechas al revés: sin nota', U.propuesta(F(todas(3, 6)), O, { desde: '2027-02-07', hasta: '2027-01-11' }), null);
ok('días del rango, los dos incluidos', U.diasDelRango('2027-01-08', '2027-03-18'), 70);
ok('2.ª ev. de 1.º (70 días): 30 días y 60 registros', U.meta(O, '2027-01-08', '2027-03-18'), { dias: 30, registros: 60 });
ok('con semanas incompletas en los extremos, cumplir cada semana da 10', U.propuesta(F(Array(11).fill([3, 6])), O, { desde: '2027-01-08', hasta: '2027-03-18' }), 10);
ok('objetivo cambiado en la app', U.propuesta(F(todas(2, 3)), { dias: 2, registros: 3 }, R4), 10);
// Actualizar conserva lo cambiado a mano
{
  const nueva = (p) => ({ propuesta: p, comentario: `auto ${p}`, uso: {} });
  let r = U.mezclarFilas({}, { a: nueva(5), b: nueva(6), c: nueva(7) }, '2.h');
  r.filas.b.notas['2.h'] = 8; r.filas.b.comentario = 'Hablado con él'; r.filas.c.notas = {}; r.filas.z = { notas: { '2.h': 3 } };
  r = U.mezclarFilas(r.filas, { a: nueva(5.5), b: nueva(6.5), c: nueva(7.5) }, '2.h');
  ok('sin tocar: se actualiza', [r.filas.a.notas['2.h'], r.filas.a.comentario], [5.5, 'auto 5.5']);
  ok('a mano: se conservan nota y comentario', [r.filas.b.notas['2.h'], r.filas.b.comentario, r.filas.b.propuesta], [8, 'Hablado con él', 6.5]);
  ok('borrada: vuelve la calculada', r.filas.c.notas['2.h'], 7.5);
  ok('alumno sin datos nuevos: se conserva', r.filas.z.notas['2.h'], 3);
  ok('dice cuáles ha conservado', r.conservadas, ['b']);
  r = U.mezclarFilas(r.filas, { b: nueva(9) }, '2.h');
  ok('a mano: también en la segunda actualización', r.filas.b.notas['2.h'], 8);
}
// Emparejamiento por orden
ok('emparejar por orden natural', U.emparejarPorOrden(['2GAS-10', '2GAS-02', '2GAS-01'], ['ALUSEGGASA1', 'ALUSEGGASA2', 'ALUSEGGASA3']), { '2GAS-01': 'ALUSEGGASA1', '2GAS-02': 'ALUSEGGASA2', '2GAS-10': 'ALUSEGGASA3' });
ok('respeta lo ya emparejado', U.emparejarPorOrden(['B01', 'B02'], ['ALUSEGGASA1', 'ALUSEGGASA2'], { B01: 'ALUSEGGASA2' }), { B01: 'ALUSEGGASA2', B02: 'ALUSEGGASA1' });
// Periodo de la evaluación desde el calendario escolar
ok('1.ª ev. de 1.º', U.periodoEvaluacion(C.calendarioEscolar.eventos, 'G1', 1), { desde: '2026-09-14', hasta: '2026-12-22' });
ok('2.ª ev. de 1.º', U.periodoEvaluacion(C.calendarioEscolar.eventos, 'G1', 2), { desde: '2027-01-08', hasta: '2027-03-18' });
ok('3.ª ev. de 1.º (en el calendario, final ordinaria)', U.periodoEvaluacion(C.calendarioEscolar.eventos, 'G1', 3, true), { desde: '2027-03-30', hasta: '2027-06-21' });
ok('2.ª ev. de 2.º (en el calendario, final ordinaria)', U.periodoEvaluacion(C.calendarioEscolar.eventos, 'G2', 2, true), { desde: '2027-01-08', hasta: '2027-03-01' });

// En las notas: cuenta como una nota más del CE
const A = 'ALUSEGGASA1', B = 'ALUPRIGASA1';
const m79 = P.modulos.find((m) => m.codigo === '1279'), m74 = P.modulos.find((m) => m.codigo === '1274');
const ce = (m, c) => m.ce.find((x) => x.codigo === c);
const uso = (mod, c, clave, v) => ({ instrumento: 'USO', modulo: mod, ces: [c], fecha: '2026-12-20', titulo: 'Uso de CIFEAFARM', filas: { [clave]: { notas: { [c]: v } } } });
let ctx = { apartadosLibreta: P.libretaApartados, practicas: [{ fecha: 'a', ces: [{ modulo: '1279', codigo: '4.c' }], filas: { [A]: { valor: 6 } } }], calificaciones: [uso('1279', '4.c', A, 9)] };
ok('PP (1279 4.c): práctica 6 + uso 9 = 7,5', N.notaCE(m79, ce(m79, '4.c'), A, ctx).valor, 7.5);
ctx = { apartadosLibreta: P.libretaApartados, calificaciones: [uso('1274', '2.h', B, 8)] };
ok('TP (1274 2.h): solo uso 8 = 8 (sin libreta)', N.notaCE(m74, ce(m74, '2.h'), B, ctx).valor, 8);
ctx.calificaciones.push({ instrumento: 'TP', modulo: '1274', ces: ['2.h'], fecha: 'b', filas: { [B]: { notas: { '2.h': 6 } } } });
ok('TP: trabajo 6 + uso 8 = 7', N.notaCE(m74, ce(m74, '2.h'), B, ctx).valor, 7);
ok('el uso no cuenta en otro CE', N.notaCE(m74, ce(m74, '1.b'), B, ctx).valor, null);

// Apartado CIFEAFARM propio desde la 2.ª evaluación de 2026-2027
{
  const m76 = P.modulos.find((m) => m.codigo === '1276');
  const pesos = (m, ev) => N.partesDe(m, ev).map((p) => `${p.id} ${Math.round(p.peso * 100)}`).join(', ');
  ok('1.ª ev. de 2026-2027: reparto anterior', pesos(m74, 1), 'examen 45, practicas 20, libreta 20, actitud 15');
  ok('2.ª ev.: reparto nuevo', pesos(m74, 2), 'examen 45, practicas 20, libreta 10, cifeafarm 10, actitud 15');
  ok('1.ª ev. del curso siguiente: reparto nuevo', pesos({ ...m74, curso: '2027-2028' }, 1), pesos(m74, 2));
  ok('los pesos suman 100', Math.round(N.PARTES.reduce((s, p) => s + p.peso, 0) * 100), 100);
  const antigua = uso('1274', '2.h', B, 8), nueva = { ...uso('1274', '2.h', B, 5), ev: 2 };
  const c = { modulos: P.modulos, apartadosLibreta: P.libretaApartados, calificaciones: [antigua] };
  const parte = (m, ev, id) => N.notaApartados(m, ev, B, c).partes.find((p) => p.id === id);
  const antes = [N.notaCE(m74, ce(m74, '2.h'), B, c).valor, N.notaBoletin(m74, 1, B, c)];
  c.calificaciones.push(nueva);
  ok('la nota de la 2.ª no mueve la 1.ª (CE, RA y apartados)', [N.notaCE(m74, ce(m74, '2.h'), B, c).valor, N.notaBoletin(m74, 1, B, c)], antes);
  ok('1.ª: CIFEAFARM sigue dentro de Prácticas', parte(m74, 1, 'practicas').valor, 8);
  ok('2.ª: apartado propio en 1274', parte(m74, 2, 'cifeafarm').valor, 5);
  ok('2.ª: la misma nota en 1276', parte(m76, 2, 'cifeafarm').valor, 5);
  ok('2.ª: no se repite en Prácticas', parte(m74, 2, 'practicas').valor, null);
  ok('3.ª: sin nota todavía', parte(m74, 3, 'cifeafarm').valor, null);
  c.apartados = [{ modulo: '1274', ev: 2, filas: { [B]: { cifeafarm: { nota: 9 } } } }];
  ok('a mano en 1274: vale también en 1276', parte(m76, 2, 'cifeafarm').valor, 9);
  c.calificaciones = [{ ...uso('1279', '4.c', A, 6), ev: 2 }];
  ok('1279: entra en el CE 4.c, que es de la 2.ª', N.notaCE(m79, ce(m79, '4.c'), A, c).valor, 6);
  // 8×0,45 + 6×0,2 + 9×0,1 + 5×0,1 + 7×0,15 = 7,25
  c.apartados = [{ modulo: '1279', ev: 2, filas: { [A]: { examen: { nota: 8 }, practicas: { nota: 6 }, libreta: { nota: 9 }, cifeafarm: { nota: 5 }, actitud: { nota: 7 } } } }];
  ok('nota completa con los cinco apartados: 7,25', [N.notaApartados(m79, 2, A, c).real, N.notaApartados(m79, 2, A, c).completa], [7.25, true]);
}

console.log(fallos ? `\n${fallos} pruebas fallidas` : '\nTodas las pruebas correctas');
process.exit(fallos ? 1 : 0);
