// Pruebas de restaurar la copia de seguridad: node pruebas/copia.test.mjs (datos inventados)
import * as C from '../js/cripto.js';
import { validarCopia, llaveDeCopia, descifrarCopia, compararCopia, resumenTipos, mismaClave } from '../js/copia.js';

let fallos = 0;
const ok = (t, a, b) => { const bien = JSON.stringify(a) === JSON.stringify(b); if (!bien) fallos++; console.log(`${bien ? 'OK ' : 'MAL'} ${t}${bien ? '' : ` → ${JSON.stringify(a)} (esperado ${JSON.stringify(b)})`}`); };
const falla = async (t, fn, texto) => { try { await fn(); ok(t, 'no falló', texto); } catch (e) { ok(t, e.message.includes(texto), true); } };

const ITER = 1000; // en la app son 600 000; aquí basta con pocas para que la prueba sea rápida
async function cuenta(clave) {
  const sal = C.salAleatoria();
  const llave = await C.llaveCifrado(clave, sal, ITER);
  return { sal, iteraciones: ITER, verificador: await C.crearVerificador(llave), llave };
}
async function hacerCopia(perfil, objetos, borrados = []) {
  const registros = [];
  for (const o of objetos) registros.push({ id: o.id, datos: await C.cifrar(perfil.llave, o, o.id), borrado: false });
  for (const id of borrados) registros.push({ id, datos: await C.cifrar(perfil.llave, { id, borrado: true }, id), borrado: true });
  return { app: 'DIACLASHOM', version: '0.28.0', fecha: '2026-12-19T19:00:00Z', correo: 'x@y.z', sal: perfil.sal, iteraciones: perfil.iteraciones, verificador: perfil.verificador, registros };
}

const A = await cuenta('clave-de-prueba-1');
const enCopia = [
  { id: 'm1', tipo: 'modulo', codigo: '1274', nombre: 'OCRC', mod: '2026-12-01' },
  { id: 'a1', tipo: 'alumno', clave: 'ALU1', grupo: 'G1', nombre: 'Ana', mod: '2026-12-01' },
  { id: 'p1', tipo: 'practica', fecha: '2026-11-03', filas: { ALU1: { valor: 7 } }, mod: '2026-12-01' },
  { id: 'p2', tipo: 'practica', fecha: '2026-11-05', filas: { ALU1: { valor: 6 } }, mod: '2026-12-01' },
  { id: 's1', tipo: 'sesion', fecha: '2026-11-03', modulos: ['1274'], mod: '2026-12-01' },
];
const copia = await hacerCopia(A, enCopia, ['viejo']);

ok('valida una copia buena', validarCopia(copia).app, 'DIACLASHOM');
await falla('rechaza un json que no es copia', () => validarCopia({ diaclashom: 'tablillas' }), 'no es una copia');
await falla('rechaza una copia sin registros', () => validarCopia({ app: 'DIACLASHOM' }), 'incompleta');

// Misma cuenta: se abre con la llave en uso, sin pedir clave
ok('misma clave', mismaClave(copia, A), true);
const l1 = await llaveDeCopia(copia, { perfil: A, llaveActual: A.llave });
const { objetos, ilegibles } = await descifrarCopia(copia, l1);
ok('descifra todos menos los borrados', [objetos.length, ilegibles], [5, 0]);

// Lo de ahora: falta p2, p1 ha cambiado, el resto igual (aunque con otra fecha de modificación)
const actuales = new Map([
  ['m1', { ...enCopia[0], mod: '2026-12-18' }],
  ['a1', { ...enCopia[1], mod: '2026-12-18' }],
  ['p1', { ...enCopia[2], filas: { ALU1: { valor: 9 } }, mod: '2026-12-18' }],
  ['s1', { ...enCopia[4], mod: '2026-12-18' }],
  ['otra', { id: 'otra', tipo: 'anotacion', texto: 'posterior a la copia' }],
]);
const r = compararCopia(objetos, actuales);
ok('nuevos: lo que ya no está', r.nuevos.map((o) => o.id), ['p2']);
ok('distintos: lo que ha cambiado', r.distintos.map((o) => o.id), ['p1']);
ok('distinto trae lo de la copia', r.distintos[0].filas.ALU1.valor, 7);
ok('iguales: sin contar la fecha de modificación', r.iguales.map((o) => o.id), ['m1', 'a1', 's1']);
ok('resumen por tipos', resumenTipos(r.nuevos), '1 prácticas');

// Otra cuenta u otra clave (p. ej. tras crear la cuenta de nuevo): pide la clave de la copia
const B = await cuenta('otra-clave-2');
ok('otra clave: no es la misma', mismaClave(copia, B), false);
await falla('sin la clave de la copia, la pide', () => llaveDeCopia(copia, { perfil: B, llaveActual: B.llave }), 'otra clave');
await falla('con una clave equivocada, lo dice', () => llaveDeCopia(copia, { perfil: B, llaveActual: B.llave, claveCopia: 'mal' }), 'no es la clave');
const l2 = await llaveDeCopia(copia, { perfil: B, llaveActual: B.llave, claveCopia: 'clave-de-prueba-1' });
const o2 = (await descifrarCopia(copia, l2)).objetos;
ok('con la clave buena, se abre', o2.length, 5);
// En la cuenta nueva, la app creó sus propios módulo y alumno (otros ids): se emparejan por código y clave
const nueva = new Map([
  ['mX', { id: 'mX', tipo: 'modulo', codigo: '1274', nombre: 'OCRC' }],
  ['aX', { id: 'aX', tipo: 'alumno', clave: 'ALU1', grupo: 'G1' }],
]);
const r2 = compararCopia(o2, nueva);
ok('no duplica módulos ni alumnos', r2.nuevos.map((o) => o.id), ['p1', 'p2', 's1']);
ok('el alumno con nombre cae en el registro que ya hay', r2.distintos.map((o) => o.id), ['aX']);
ok('el módulo igual, con el id de la cuenta nueva', r2.iguales.map((o) => o.id), ['mX']);

// Un registro que no se puede descifrar se cuenta, no rompe
const rota = { ...copia, registros: [...copia.registros, { id: 'z', datos: 'AAAA', borrado: false }] };
ok('registro ilegible: se cuenta aparte', (await descifrarCopia(rota, l1)).ilegibles, 1);

console.log(fallos ? `${fallos} pruebas fallidas` : 'Todas las pruebas correctas');
process.exit(fallos ? 1 : 0);
