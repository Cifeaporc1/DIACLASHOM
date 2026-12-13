# DIACLASHOM

Cuaderno privado del profesor para los módulos 1274, 1276 y 1279 del CFGS Ganadería y Asistencia en Sanidad Animal (CIFEA Lorca).

Es una app web instalable (PWA). Funciona en el móvil Android y en el PC, sin conexión, y sincroniza a través de Supabase.

## Privacidad

- Todos los datos se cifran **en el dispositivo** (AES-GCM de 256 bits, llave derivada de la clave del profesor con PBKDF2-SHA-256, 600 000 iteraciones) antes de guardarse o enviarse.
- Supabase solo almacena bloques cifrados. Ni Supabase ni GitHub pueden leerlos.
- Este repositorio contiene el programa, la programación didáctica (RA y CE) y las claves genéricas de alumno. No contiene ningún dato de evaluación.
- Si se olvida la clave, los datos son irrecuperables.

## Puesta en marcha (una sola vez)

1. **Supabase → SQL Editor:** pegar y ejecutar `supabase/esquema.sql`.
2. **Supabase → Authentication:** desactivar la confirmación de correo antes de crear la cuenta. Después de crearla, desactivar el alta de usuarios nuevos.
3. **GitHub → Settings → Pages:** publicar desde la rama `main`, carpeta raíz.
4. **Supabase → SQL Editor (desde la 0.22):** pegar y ejecutar `supabase/archivos.sql` para guardar los originales de los documentos.
5. Abrir la app en el móvil, «Crear cuenta», y desde el menú de Chrome «Añadir a pantalla de inicio» o «Instalar app».

## Estructura

| Ruta | Contenido |
| --- | --- |
| `index.html`, `estilos.css` | Página y estilos |
| `js/cripto.js` | Cifrado y derivación de claves |
| `js/almacen.js` | Almacén local cifrado (IndexedDB) |
| `js/nube.js` | Conexión con Supabase |
| `js/datos.js` | Estado, guardado y sincronización |
| `js/app.js` | Acceso, marco y enrutado |
| `js/diario.js` | Sesiones, anotaciones, charlas y reuniones |
| `js/notas.js` | Motor de cálculo de notas (sin pantallas) |
| `js/calificar.js` | Prácticas, trabajos, pruebas, libreta y notas |
| `pruebas/notas.test.mjs` | Pruebas del cálculo: `node pruebas/notas.test.mjs` |
| `datos/programacion-2026-2027.json` | Módulos, RA, CE, pesos, horario y claves, extraídos de las tablas del curso |
| `supabase/esquema.sql` | Tablas y seguridad por filas |
| `js/cierre.js` | Faltas, recuperaciones, empresa y nota final |
| `js/exportar.js` | Exportación a Excel |
| `js/apartados.js` | Nota por apartados (examen 45, prácticas 20, libreta 20, actitud 15): pantalla de cada evaluación y detalle del alumno |
| `js/correccion.js` | Corrección de tablillas de un examen a partir de lo que Claude lee en las fotos de las portadas |
| `js/documentos.js` · `js/documentos-nucleo.js` | Cajón desastre, material de clase por módulo y evaluación (enlazado con los exámenes) y programaciones completas, con buscador. Pruebas: `node pruebas/documentos.test.mjs` |
| `supabase/archivos.sql` | Cubo «archivos» de Supabase Storage para los originales de los documentos (cifrados), con acceso solo a la carpeta propia. Ejecutar una vez |
| `js/informe-encargado.js` · `js/encargados.js` | Informe del encargado leído por Claude (petición, lectura del JSON y aplicación a la práctica) y tabla de prácticas del encargado por evaluación. Pruebas en `node pruebas/encargado.test.mjs` |
| `js/ical.js` | Lector de calendarios iCal (eventos repetidos, excepciones) |
| `js/reparto.js` · `js/grupos.js` | Hacer grupos (por personas por grupo o por número de grupos) desde una práctica, una sesión o Alumnos; evita repetir parejas del reparto anterior. Pruebas: `node pruebas/reparto.test.mjs` |
| `js/encargado.js` | Turno de encargado (1.º del primero al último, 2.º al revés; no preparado o falta sin justificar = pierde el turno; falta justificada = lo conserva) y plazo del informe (48 h). Pruebas: `node pruebas/encargado.test.mjs` |
| `js/curso.js` | Calendario del curso (mes: calendario escolar + Google + tus clases) y horarios (tuyo, 1.º y 2.º). El calendario escolar y los horarios de grupo vienen en `datos/calendario-horarios-2026-2027.json` (con nombres de profesores, por decisión de Luis); se puede importar otro archivo desde la app y entonces se guarda cifrado |
| `js/agenda.js` | Google Calendar en Hoy y en la Semana; crear reunión o salida desde un evento |
| `supabase/funciones/calendario/index.ts` | Función de Supabase que lee la dirección iCal secreta (Google no deja leerla desde el navegador). Solo acepta direcciones de calendar.google.com y exige sesión iniciada |
| `pruebas/ical.test.mjs` | `TZ=Europe/Madrid node pruebas/ical.test.mjs` |
| `js/cifeafarm.js` · `js/uso.js` | Uso de CIFEAFARM: trae el informe de uso de cada alumno de la app de las granjas (con la cuenta de administrador de CIFEAFARM, guardada cifrada), empareja alias y claves y crea una calificación «Uso de CIFEAFARM» con la propuesta de nota del CE de registros. Pruebas: `node pruebas/uso.test.mjs` |
| `js/examenes.js` · `js/examen-nucleo.js` · `js/examen-doc.js` · `js/docx.js` · `js/material.js` | Exámenes (Más → Exámenes): datos y CE de prueba escrita de la evaluación, material de clase (texto sacado en el aparato de Word .docx y PDF, guardado cifrado en el examen), petición para Claude con el material y lo dado según el diario, importación de las preguntas (JSON), edición, informe de RA y CE, Word corregido (generado sin librerías) y PDF para imprimir. Pruebas: `node pruebas/examen.test.mjs` |
| `vendor/` | supabase-js 2.117.2 (MIT), SheetJS 0.18.5 (Apache 2.0) y pdf.js 3.11.174 (Apache 2.0, solo se carga al añadir un PDF) |

## Google Calendar (solo lectura)

La dirección iCal secreta se guarda cifrada como un registro más. La app la envía a la función `calendario` de Supabase, que descarga el calendario y lo devuelve; la función no guarda nada. La app no escribe en Google.

## Fases

1. Base: cifrado, acceso, sincronización, programación y alumnos.
2. Diario: sesiones, salidas, anotaciones, charlas y reuniones.
3. Calificar: prácticas con encargado, trabajos, pruebas, observación directa y libreta.
4. Cierre y Excel: faltas, recuperaciones, empresa, nota final, exportación. **(versión 0.4.0)**
5. Nuevo curso. *(pendiente)*

## Versiones posteriores

- Nombres de alumnos: importación desde Excel en el aparato (cifrados), orden alfabético, ocultar nombres y Excel con o sin nombres. Ajuste manual de actitud en la nota final.
- **0.6.0:** Google Calendar en Hoy y Semana (solo lectura); crear reunión o salida desde un evento.
- **0.7.0:** Calendario (mes) con calendario escolar, Google y clases; horarios del profesor, 1.º y 2.º GASA.
- **0.7.1:** calendario escolar y horarios de grupo incluidos en la app (sin importar).
- **0.8.0:** turno de encargado (no preparado = 0 y pierde el turno), control del informe (48 h) y aviso en Hoy.
- **0.9.0:** libreta con 5 apartados al 20 %, imprescindible en los tres módulos (sin libreta = prácticas NE); revisiones sin avisar.
- **0.10.0:** hacer grupos por tamaño o por número, sin repetir parejas del día anterior.
- **0.11.0:** uso de CIFEAFARM (Más → Uso de CIFEAFARM o Notas): propuesta de nota para 1274 · 2.h (1.º) y 1279 · 4.c (2.º) con los días de trabajo en la app de las granjas, los registros, las tareas del protocolo y los registros corregidos por otros. Luis la ajusta a mano y cuenta como una nota más del CE (peso 1, también en los CE PP). Necesita ejecutar `sql/14_informe_uso.sql` en el Supabase de CIFEAFARM.
- **0.12.0:** exámenes. Claude escribe las preguntas en el chat del proyecto a partir del material (test de 4 opciones con distractores plausibles y desarrollo corto con ideas clave); la app las importa, deja editarlas, pedir otra o subir el nivel de cada una, hace el informe de RA y CE (cubiertos y sin cubrir), el Word corregido (tablilla con soluciones, ideas clave e informe) y el PDF para imprimir (sin soluciones). El test resta 1/3 por error. Crea la calificación PE con los CE del examen.
- **0.13.0:** portada y tablilla con el estilo de la plantilla de Luis (una página: datos centrados en Arial, «Cada 3 mal quita 1 bien», tablilla de 10 en 10 con casilla para la letra; desarrollo sombreado a continuación). Material de clase en la app: se añaden Word (.docx) y PDF al examen, la app saca el texto y lo mete en la petición (copiar o guardar como archivo).
- **0.13.1:** las respuestas correctas del test no siguen ningún patrón: al importar se recolocan las opciones (sin tres iguales seguidas, sin escaleras y con las cuatro letras repartidas); botón para recolocarlas de nuevo y secuencia de correctas a la vista.
- **0.13.2:** petición con la sigla del módulo.
- **0.13.3:** importar las preguntas desde un archivo .json, además de pegándolas.
- **0.13.4:** el reparto de respuestas correctas sin patrón funciona también con exámenes largos (80 preguntas o más); «días anteriores» ya no bloquea una pregunta.
- **0.14.0:** examen solo de test: siempre sobre 10 con la fórmula (A − E/3) × 10 / N, impresa en pequeño en la portada; con test y desarrollo, Luis fija al pedir las preguntas los puntos de cada parte. La petición recuerda no preguntar por nombres o números de leyes ni escribir «según los apuntes».
- **0.14.1:** PDF para imprimir sin fecha, hora, dirección ni número de página del navegador (página sin márgenes); solo un encabezado propio con el módulo y la evaluación en cada hoja.
- **0.14.2:** botón para quitar de golpe las preguntas de desarrollo y dejar el examen solo de test.
- **0.15.0:** modelos B, C… de un examen para quien no pudo hacerlo: copia con la misma estructura, material y CE, con otro orden de preguntas y otras letras correctas y «MODELO B» en portada y encabezado; petición para que Claude reformule el modelo entero y botón «Reformular» en cada pregunta.
- **0.15.1:** el examen original y sus modelos B, C… comparten una sola calificación (PE).
- **0.16.0:** fuente de cada pregunta de examen (documento y apartado del material donde está la respuesta), para reclamaciones: se ve y se edita en la app y sale en el Word corregido, nunca en el PDF de los alumnos. Las peticiones a Claude ya la piden, y un botón «Copiar petición de fuentes» la pide para las preguntas que no la tienen.
- **0.16.1:** en Exámenes, la lista «CE que evalúa» sigue abierta al marcar o desmarcar CE (se cierra tocando su título).
- **0.16.2:** marcar CE en «CE que evalúa» ya no redibuja la pantalla (en el móvil desmarcaba la casilla y volvía al principio de la lista); se guarda al momento y el examen se actualiza al cerrar la lista.
- **0.17.0:** CE del examen elegidos según el material, de cualquier evaluación (en estos módulos los CE se vuelven a dar a lo largo del curso). Si Luis no marca CE, Claude los elige al escribir las preguntas a partir de la lista completa del módulo. Todas las preguntas cuentan en la nota del examen, también las de CE de otras evaluaciones. Al cargar las preguntas, la app avisa arriba de cuántas preguntas y CE son de otras evaluaciones y deja quitarlas o pedir más (de otras evaluaciones o de la del examen). El Word corregido pone junto a la fuente y al CE de cada pregunta a qué evaluación pertenece según la programación. La calificación PE de un examen nuevo tiene una sola columna, «Nota del examen», que se pone igual en cada CE de prueba escrita de la evaluación del examen (en la final, de todas); las calificaciones de exámenes anteriores no cambian.
- **0.18.0:** nota por apartados en los tres módulos, junto al cálculo por CE y RA: Examen 45 % (media de las pruebas escritas de la evaluación; las recuperaciones y finales no entran), Prácticas 20 % (prácticas con las reglas de siempre más trabajos, observación directa y uso de CIFEAFARM de la evaluación, cada uno como una nota más), Libreta 20 % y Faltas y actitud 15 % (la pone Luis; la app enseña las faltas). Nueva pantalla de cada evaluación (Notas → «Notas por apartados») con las columnas de cada parte, la nota por apartados, la de CE/RA y el boletín, y un selector de qué cálculo va al boletín (por defecto, CE y RA). Detalle de cada alumno con de dónde sale cada apartado (exámenes con sus RA y CE, prácticas día a día, apartados de la libreta, faltas), nota a mano y aclaración en cada apartado, y un botón para copiar el detalle ante una reclamación. En la práctica diaria, el teclado tiene un modo «Nota del encargado»: si hay nota tuya y del encargado, cuenta la media (también en el CE PP). La nota final y la ficha de nota final enseñan las notas de cada evaluación. El Excel añade las columnas de los apartados.
- **0.19.0:** nota final por apartados, para comparar con la de RA: cada evaluación con sus apartados y la final como media de las evaluaciones (redondeada, mínimo 1, sin nota mínima de examen). La recuperación del examen (de la evaluación o la final) sustituye al examen de la evaluación que esté suspensa, y el examen práctico final a las prácticas suspensas; se pueden poner a mano en la ficha de nota final. La nota de cada evaluación no cambia con la recuperación. Sin libreta entregada, esa evaluación queda suspensa y sin nota (NE) hasta que la presente, aunque se ponga a mano la nota de la libreta. La lista de nota final y el Excel añaden la final por apartados.
- **0.19.1:** en Exámenes, «O cargar el archivo (.json)» deja elegir cualquier archivo: en algunos Android los .json descargados salían en gris y no se podían seleccionar. La app comprueba después que sea un archivo de DIACLASHOM y avisa si no lo es.
- **0.20.0:** corrección de tablillas. En Notas hay un apartado «Exámenes de la evaluación» con cada examen y sus modelos; «Corregir» abre una pantalla donde se copia la petición para Claude, que lee las fotos de las portadas en el chat del proyecto y devuelve el nombre escrito, el modelo y la letra de cada casilla (JSON «tablillas»). La app empareja cada hoja con su alumno (se puede cambiar), corrige con la plantilla de su modelo y calcula aciertos, fallos, en blanco, nº de preguntas y nota con (A − E/3) × puntos del test / N (mínimo 0; con desarrollo se suman sus puntos a mano). Las respuestas se pueden escribir o corregir a mano; «?» marca una casilla dudosa. La nota pasa sola a la calificación PE del examen (apartado Examen y CE). Descarga en Excel con una hoja por alumno (incluidos los números de las preguntas acertadas, falladas y en blanco) y otra por pregunta y modelo. Las fotos llevan el nombre del alumno y salen del móvil al mandarlas al chat: decisión de Luis del 10-12-2026.
- **0.20.1:** la petición «Corregir tablillas» lleva la lista de la clase (clave y nombre) y las soluciones de cada modelo: Claude lee las portadas (fotos o un PDF con todas), comprueba examen y modelo en la carátula, asigna cada hoja a un alumno aunque el nombre esté incompleto o poco legible (con su seguridad: alta, media o baja), corrige y devuelve una tabla y el JSON. La app preselecciona el alumno que asigna Claude, marca en amarillo las asignaciones dudosas y vuelve a corregir con sus plantillas. Aviso si faltan nombres cargados.
- **0.21.0:** «Examen teórico» como apartado propio. En Notas, cada evaluación tiene su bloque «Examen teórico» con una tarjeta por examen y dos botones con recuadro: «Ver el examen» y «Corregir tablillas y notas». El apartado de la nota por apartados se llama «Examen teórico» (45 %) y la pantalla de corrección lo deja claro: la nota va a la prueba escrita y no se mezcla con prácticas ni con el examen práctico final. En la corrección, «Revisar hoja» abre las casillas una a una (verde acierto, rojo fallo, gris en blanco, amarillo dudosa), con la opción de ver solo las dudosas y la nota de lectura de Claude; al elegir la letra se recalcula y se guarda. El selector «Cálculo por CE y RA / por apartados» ahora cambia la tabla de la evaluación (RA y nota CE/RA, o los cuatro apartados) además de lo que va al boletín, con un aviso de cuál va. «Calificar trabajo, OD o examen práctico» (antes «…prueba u OD»; la prueba escrita sale del examen teórico): el selector de CE tiene «Todas las UT» y un bloque «Que Claude elija los CE»: se describe el trabajo, se copia la petición con los CE de ese instrumento, Claude valora cuáles abarca (aunque sean de varias UT) y devuelve un JSON «ces» que se aplica con un botón.
- **0.21.1:** la columna «Examen teórico» toma la nota del examen también en calificaciones de examen antiguas (sin «nota única» o sin CE marcados) y en exámenes sin evaluación guardada (usa la de sus CE). En la pantalla de la evaluación, un aviso explica por qué un examen teórico no cuenta: sin tablillas guardadas, sin su calificación, de recuperación o final, o calificación que no es prueba escrita.
- **0.21.2:** la calificación de un examen de la app es siempre el examen teórico (prueba escrita), aunque se le cambiara el instrumento a mano (por ejemplo a «Examen práctico final», que además sustituía la nota de prácticas). Al abrir la pantalla de la evaluación o la corrección se repara sola: prueba escrita, nota única, sus CE de prueba escrita y la nota del examen en cada uno.
- **0.22.0:** documentos del curso (Más → Documentos). **Cajón desastre**: firmas, listados, autorizaciones y cualquier papel que se entrega o se recoge (PDF, fotos, Word, Excel…), con categoría, grupo y descripción, filtro por categoría y buscador. **Material de clase** por módulo y evaluación, según se va dando: cada archivo se enlaza con un examen (desde el material o desde la pantalla del examen, en «Del material de clase») y su texto entra en la petición de preguntas; los archivos que se añaden en un examen se guardan también en el material. **Programaciones completas** (Más → Programación): el documento de cada módulo, con buscador en todas a la vez y ficha con el texto entero y las palabras buscadas marcadas. El original de cada archivo se cifra en el aparato y se guarda en este aparato y en el cubo «archivos» de Supabase (hace falta ejecutar una vez `supabase/archivos.sql`); sin conexión se queda pendiente y se sube al sincronizar. Del Word, del PDF con texto y del Excel se guarda además el texto, para buscar. Pruebas: `node pruebas/documentos.test.mjs`.
- **0.23.0:** exámenes. Al pedir las preguntas: junto a cada archivo del material, cuántas preguntas se quieren de él (el resto se reparte entre los demás; aviso si se pasa del total), y dos casillas más grandes, «Cómo quiero las preguntas» y «Cómo NO quiero las preguntas», que van en la petición y también en las de cambiar, reformular y añadir preguntas. Después del examen: en Corrección, «3. Revisar preguntas» enseña cada pregunta con su % de aciertos y el fallo más repetido; se puede anular una pregunta (no cuenta para nadie y la nota se calcula sobre las demás: con 80 y una anulada, sobre 79), cambiar su respuesta o dar varias por buenas, con un motivo. Se aplica a la misma pregunta en todos los modelos (la app la busca por su identificador común o, en los modelos ya hechos, por el parecido del texto, y propone las mismas opciones por su texto; se puede corregir), se recalculan todas las notas, pasan solas al examen teórico y la app dice qué notas cambian. «Dejarla como estaba» lo deshace. El Word corregido, el Excel, la fórmula de la portada y la petición de corregir tablillas reflejan las anuladas y las válidas. Los modelos nuevos llevan en cada pregunta un identificador común.
- **0.24.0 (actual):** prácticas del encargado. Ítems nuevos del encargado, al 20 % cada uno: entrega en tiempo y forma, iniciativa, objetividad en la valoración y trato de los compañeros, organización y relaciona la práctica con conocimientos teóricos. En la práctica, el encargado tiene una tabla con dos columnas, la valoración de Claude al leer su informe y la de Luis, y la nota del día es la media de las dos (sigue contando doble); además, anotaciones. «Informe del encargado: que lo lea Claude»: se copia la petición, Claude lee el informe (redacción y tabla de notas a los compañeros) y devuelve un JSON con la nota que el encargado pone a cada compañero (la «E»), su valoración de los 5 ítems con el motivo, los CE de ejecución práctica trabajados (como en las preguntas de examen), un resumen y anotaciones; la app lo aplica sin tocar las notas de Luis. Nueva tabla «Prácticas del encargado» (Notas, por módulo y evaluación): una columna por práctica con su encargado y fecha, una fila por alumno (1.º en orden de lista, 2.º al revés), y en cada día E (encargado; en su propio día, la de Claude), Tú (editable) y M (media, la que cuenta); al final, la media de la evaluación. Falta justificada: ahora cuenta 5 (antes no contaba); sin justificar y no preparado, 0. En el apartado Prácticas se siguen sumando trabajos, OD y CIFEAFARM.
