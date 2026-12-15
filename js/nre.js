// NRE (Número Regional de Estudiante): se empareja por nombre con los alumnos que ya tienen nombre en la app.
// Sin dependencias, para poder probarlo en node. Los NRE se guardan cifrados en el registro de cada alumno.

export const normNombre = (v) => String(v ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-zñ0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Un NRE válido: solo cifras (se aceptan espacios o puntos al copiar, que se quitan).
export function limpiarNRE(v) {
  const s = String(v ?? '').replace(/[\s.]/g, '').trim();
  return /^\d{4,12}$/.test(s) ? s : '';
}

// filas: [{apellido1, apellido2, nombre, nre}] del Excel; alumnos: registros de la app.
// Empareja por apellidos y nombre completos (sin tildes ni mayúsculas); si no, por los dos apellidos y el primer
// nombre, y si no, por los dos apellidos cuando solo hay un alumno con ellos. Nunca da el mismo NRE a dos alumnos.
export function emparejarNRE(filas, alumnos) {
  const conNombre = alumnos.filter((a) => a.activo !== false && (a.apellido1 || a.nombre));
  const k = (a, modo) => {
    const ap = `${normNombre(a.apellido1)}|${normNombre(a.apellido2)}`;
    if (modo === 'completo') return `${ap}|${normNombre(a.nombre)}`;
    if (modo === 'primero') return `${ap}|${normNombre(a.nombre).split(' ')[0]}`;
    return ap;
  };
  const usados = new Set();
  const asignaciones = [];
  const sinEmparejar = [];
  const invalidos = [];
  for (const f of filas) {
    const nre = limpiarNRE(f.nre);
    if (!nre) { if (f.apellido1 || f.nombre) invalidos.push(f); continue; }
    let a = null;
    for (const modo of ['completo', 'primero', 'apellidos']) {
      const c = conNombre.filter((x) => !usados.has(x.clave) && k(x, modo) === k(f, modo));
      if (c.length === 1) { a = c[0]; break; }
    }
    if (!a) { sinEmparejar.push(f); continue; }
    usados.add(a.clave);
    asignaciones.push({ clave: a.clave, nre, antes: a.nre || '', fila: f });
  }
  const sinNRE = conNombre.filter((a) => !usados.has(a.clave) && !a.nre).map((a) => a.clave);
  return { asignaciones, sinEmparejar, invalidos, sinNRE };
}
