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
ok('fuera de alcance', c.fuera.map((x) => x.n), [3]);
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
ok('con «n» sustituye esa pregunta', [r2.cambiadas, r2.preguntas[0].correcta, r2.preguntas.length], [1, 3, 2]);
let err = '';
try { X.aplicarImportacion({ preguntas: [] }, { preguntas: [{ tipo: 'test', enunciado: 'x', opciones: ['a', 'b'], correcta: 5, ce: 'zz' }] }, m79); } catch (e) { err = e.message; }
ok('rechaza preguntas mal hechas', err.includes('4 opciones') && err.includes('correcta') && err.includes('no existe'), true);
let err2 = '';
try { X.leerImportacion('hola'); } catch (e) { err2 = e.message; }
ok('texto sin examen', err2.startsWith('No encuentro'), true);
console.log(fallos ? `\n${fallos} FALLOS` : '\nTodas las pruebas correctas');
