// Pruebas del emparejamiento de NRE: node pruebas/nre.test.mjs
import { emparejarNRE, limpiarNRE } from '../js/nre.js';

let fallos = 0;
const ok = (t, a, b) => { const bien = JSON.stringify(a) === JSON.stringify(b); if (!bien) fallos++; console.log(`${bien ? 'OK ' : 'MAL'} ${t}${bien ? '' : ` → ${JSON.stringify(a)} (esperado ${JSON.stringify(b)})`}`); };

const alumnos = [
  { clave: 'A1', apellido1: 'Prueba', apellido2: 'Uno', nombre: 'Jose Luis' },
  { clave: 'A2', apellido1: 'Gómez', apellido2: 'Soler', nombre: 'Lucía' },
  { clave: 'A3', apellido1: 'Gómez', apellido2: 'Soler', nombre: 'Marta' },
  { clave: 'A4', apellido1: 'Ejemplo', apellido2: 'Dos', nombre: 'Ana Sofía' },
  { clave: 'A5', apellido1: 'Ficticia', apellido2: 'Tres', nombre: 'María Rosa', nre: '111' },
  { clave: 'A6', apellido1: '', apellido2: '', nombre: '', activo: false },
  { clave: 'A7', apellido1: 'Inventada', apellido2: 'Cuatro', nombre: 'Rocío' },
];
const filas = [
  { nre: '2001', apellido1: 'PRUEBA', apellido2: 'UNO', nombre: 'JOSÉ LUIS' },
  { nre: '2002', apellido1: 'GÓMEZ', apellido2: 'SOLER', nombre: 'LUCÍA' },
  { nre: '2003', apellido1: 'GÓMEZ', apellido2: 'SOLER', nombre: 'MARTA' },
  { nre: '2004', apellido1: 'EJEMPLO', apellido2: 'DOS', nombre: 'ANA' },
  { nre: '2005', apellido1: 'FICTICIA', apellido2: 'TRES', nombre: 'MARÍA ROSA' },
  { nre: '2006', apellido1: 'NOESTA', apellido2: 'ENLAAPP', nombre: 'PEPA' },
  { nre: 'abc', apellido1: 'INVENTADA', apellido2: 'CUATRO', nombre: 'ROCÍO' },
];
const r = emparejarNRE(filas, alumnos);
const m = Object.fromEntries(r.asignaciones.map((x) => [x.clave, x.nre]));
ok('nombre con tildes y mayúsculas', m.A1, '2001');
ok('hermanas con los mismos apellidos: cada una el suyo', [m.A2, m.A3], ['2002', '2003']);
ok('nombre compuesto incompleto: por los apellidos', m.A4, '2004');
ok('cambia un NRE que ya tenía y lo dice', r.asignaciones.find((x) => x.clave === 'A5').antes, '111');
ok('alumno que no está en la app: sin emparejar', r.sinEmparejar.map((f) => f.nombre), ['PEPA']);
ok('NRE que no es un número: inválido', r.invalidos.map((f) => f.nombre), ['ROCÍO']);
ok('alumnos de la app que se quedan sin NRE', r.sinNRE, ['A7']);
ok('no usa las claves de baja', r.asignaciones.some((x) => x.clave === 'A6'), false);
ok('limpia espacios y puntos', limpiarNRE(' 1.234.567 '), '1234567');
ok('número de Excel', limpiarNRE(7654321), '7654321');
// Ambiguo: dos alumnos con los mismos apellidos y el Excel trae un nombre que no coincide con ninguno
const r2 = emparejarNRE([{ nre: '9', apellido1: 'Gómez', apellido2: 'Soler', nombre: 'Laura' }], alumnos);
ok('apellidos repetidos y nombre distinto: no adivina', r2.asignaciones.length, 0);

console.log(fallos ? `${fallos} pruebas fallidas` : 'Todas las pruebas correctas');
process.exit(fallos ? 1 : 0);
