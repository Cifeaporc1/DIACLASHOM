import fs from 'node:fs';
// Pruebas del motor de notas. Ejecutar: node pruebas/notas.test.mjs
const N = await import('../js/notas.js');
const P = JSON.parse(fs.readFileSync(new URL('../datos/programacion-2026-2027.json', import.meta.url),'utf8'));
const m79 = P.modulos.find(m=>m.codigo==='1279'), m74 = P.modulos.find(m=>m.codigo==='1274');
const apartadosLibreta = P.libretaApartados;
let fallos = 0;
const ok = (nombre, real, esperado) => { const b = (real===esperado) || (typeof real==='number' && typeof esperado==='number' && Math.abs(real-esperado)<1e-9); if(!b) fallos++; console.log(b?'OK  ':'FALLO', nombre, '→', real, b?'':`(esperado ${esperado})`); };
const A='ALUSEGGASA1';
const ce = (m,c)=>m.ce.find(x=>x.codigo===c);
const prac = (fecha, ces, fila) => ({fecha, ces, filas:{[A]:fila}});
const C2d=[{modulo:'1279',codigo:'2.d'}];

// 1. PP con encargado doble, falta y justificada
let ctx={apartadosLibreta, practicas:[prac('a',C2d,{valor:7}),prac('b',C2d,{valor:8}),prac('c',C2d,{rol:'encargado',items:[9,9,9,9,9]}),prac('d',C2d,{asiste:'falta'}),prac('e',C2d,{asiste:'justificada',valor:2})]};
ok('PP 7, 8, encargado 9 ×2, falta 0, justificada 5 → 38/6', N.notaCE(m79,ce(m79,'2.d'),A,ctx).valor, 38/6);
// encargado con ítems incompletos no cuenta
ctx.practicas.push(prac('f',C2d,{rol:'encargado',items:[10,10,null,10,10]}));
ok('encargado incompleto se ignora', N.notaCE(m79,ce(m79,'2.d'),A,ctx).valor, 38/6);
// 2. examen práctico sustituye
ctx.calificaciones=[{instrumento:'EXP',modulo:'1279',ces:['2.d'],filas:{[A]:{notas:{'2.d':5.5}}}}];
ok('examen práctico sustituye', N.notaCE(m79,ce(m79,'2.d'),A,ctx).valor, 5.5);
// 3. Sin libreta → CE PP sin evaluar (NE)
ctx.libretas=[{grupo:'G2',ev:1,filas:{[A]:{entregada:false}}}];
let r=N.notaCE(m79,ce(m79,'2.d'),A,ctx); ok('1279 sin libreta: PP sin evaluar', r.valor, null); ok('estado', r.estado, 'NE: sin libreta');
// 1274 no exige libreta
const C74=[{modulo:'1274',codigo:'1.b'}];
ctx={apartadosLibreta, practicas:[prac('a',C74,{valor:7})], libretas:[{grupo:'G1',ev:1,filas:{[A]:{entregada:false}}}]};
ok('1274 sin libreta: también PP sin evaluar', N.notaCE(m74,ce(m74,'1.b'),A,ctx).valor, null);
// 4. TP con libreta
const trab=(cod,v,m='1279')=>({instrumento:'TP',modulo:m,ces:[cod],filas:{[A]:{notas:{[cod]:v}}}});
ctx={apartadosLibreta, calificaciones:[trab('1.b',8)], libretas:[{grupo:'G2',ev:1,filas:{[A]:{entregada:true,apartados:[7,6,7,8,9]}}}]};
ok('TP 8 + libreta 7,4', Math.round(N.notaCE(m79,ce(m79,'1.b'),A,ctx).valor*100)/100, 7.7);
ok('TP sin trabajo: la libreta sola no da nota', N.notaCE(m79,ce(m79,'1.c'),A,ctx).valor, null);
ctx.libretas[0].filas[A]={entregada:false};
ok('TP 8 + libreta no entregada (0)', N.notaCE(m79,ce(m79,'1.b'),A,ctx).valor, 4);
ctx.libretas[0].filas[A]={entregada:true,apartados:[7,6,7,null,9]};
ok('libreta incompleta no cuenta', N.notaCE(m79,ce(m79,'1.b'),A,ctx).valor, 8);
ctx.calificaciones.push(trab('1.b',6));
ok('dos trabajos del mismo CE: media', N.notaCE(m79,ce(m79,'1.b'),A,ctx).valor, 7);

// 5. Evaluación completa de 1279, 1.ª ev: todos los CE a 6
function todo(m, ev, valor){
  const cal=[], pr=[];
  for(const c of m.ce.filter(x=>x.ev===ev)){
    if(c.instrumento==='PP') pr.push(prac('x',[{modulo:m.codigo,codigo:c.codigo}],{valor:valor(c)}));
    else cal.push({instrumento:c.instrumento,modulo:m.codigo,ces:[c.codigo],filas:{[A]:{notas:{[c.codigo]:valor(c)}}}});
  }
  return {apartadosLibreta, practicas:pr, calificaciones:cal, libretas:[], ajustes:[]};
}
ctx=todo(m79,1,()=>6);
let e=N.notaEvaluacion(m79,1,A,ctx);
ok('1279 ev1 todo 6: real', e.real, 6); ok('boletín', e.boletin, 6); ok('completa', e.completa, true); ok('RA de la 1.ª', e.ras.map(r=>r.codigo).join(','), 'RA1,RA2,RA3');
ctx.ajustes=[{modulo:'1279',ev:1,filas:{[A]:0.5}}];
e=N.notaEvaluacion(m79,1,A,ctx); ok('ajuste +0,5: real 6,5', e.real, 6.5); ok('boletín 7 (x,5 sube)', e.boletin, 7);
ctx.ajustes=[{modulo:'1279',ev:1,filas:{[A]:3}}];
ok('ajuste limitado a +1', N.notaEvaluacion(m79,1,A,ctx).real, 7);
// RA2 bajo: CE de RA2 a 3, resto 8 → RA1 8, RA2 3, RA3 8 → (1.6+0.9+1.6)/0.7 = 5.857 → boletín máx 4
ctx=todo(m79,1,(c)=>c.ra==='RA2'?3:8);
e=N.notaEvaluacion(m79,1,A,ctx); ok('RA2 < 5: real', e.real, 5.86); ok('RA < 5: boletín máximo 4', e.boletin, 4);
// Faltan CE: quitar 1.a
ctx=todo(m79,1,()=>6); ctx.calificaciones=ctx.calificaciones.filter(c=>!c.ces.includes('1.a'));
e=N.notaEvaluacion(m79,1,A,ctx); ok('falta un CE: faltanCE', e.faltanCE, 1); ok('RA1 provisional con el resto', e.ras[0].valor, 6);
// RA sin ninguna nota → evaluación incompleta
ctx=todo(m79,1,(c)=>c.ra==='RA3'?null:6); ctx.practicas=ctx.practicas.filter(p=>p.filas[A].valor!==null); ctx.calificaciones=ctx.calificaciones.filter(c=>c.filas[A].notas[c.ces[0]]!==null);
e=N.notaEvaluacion(m79,1,A,ctx); ok('sin RA3: incompleta', e.completa, false); ok('real provisional con RA1 y RA2', e.real, 6);
// Ponderación real: RA1 todo 10, RA2 todo 5, RA3 todo 7 → (2+1.5+1.4)/0.7 = 7
ctx=todo(m79,1,(c)=>({RA1:10,RA2:5,RA3:7})[c.ra]);
ok('ponderación de RA (20/30/20 %)', N.notaEvaluacion(m79,1,A,ctx).real, 7);
// Ponderación de CE dentro del RA: RA1 1.a(15%)=10, resto 0 → 1.5
ctx=todo(m79,1,(c)=>c.codigo==='1.a'?10:0);
ok('ponderación de CE (1.a 15 %)', N.notaRA(m79,m79.ra[0],A,ctx).valor, 1.5);
// Redondeo
ok('redondear 4,5', N.redondear(4.5), 5); ok('redondear 6,49', N.redondear(6.49), 6); ok('redondear 0,9', N.redondear(0.9), 1);
ok('libreta 20 % cada apartado', Math.round(N.notaLibreta({entregada:true,apartados:['6','7,5',8,9,10]},apartadosLibreta)*1000)/1000, 8.1);
// 1.º: práctica común con CE de 1274 y 1276
const m76=P.modulos.find(m=>m.codigo==='1276');
const pc=prac('x',[{modulo:'1274',codigo:'1.b'},{modulo:'1276',codigo:'1.c'}],{rol:'encargado',items:[8,8,8,8,8]});
ctx={apartadosLibreta, practicas:[pc, prac('y',[{modulo:'1274',codigo:'1.b'}],{valor:5})]};
ok('práctica común cuenta en 1274', N.notaCE(m74,ce(m74,'1.b'),A,ctx).valor, 7);
ok('práctica común cuenta en 1276', N.notaCE(m76,ce(m76,'1.c'),A,ctx).valor, 8);

// ---------- Fase 4: faltas y nota final ----------
const todoMod=(m,valor)=>{ const c={apartadosLibreta, practicas:[], calificaciones:[], libretas:[], ajustes:[], faltas:[], finales:[]};
  for(let ev=1; ev<=m.evaluaciones; ev++){ const t=todo(m,ev,valor); c.practicas.push(...t.practicas); c.calificaciones.push(...t.calificaciones); } return c; };
ok('límite de faltas 1279', N.limiteFaltas(m79), 40.95);
ok('límite de faltas 1274', N.limiteFaltas(m74), 67.2);
ctx=todoMod(m79,()=>6);
ctx.faltas=[{modulo:'1279',ev:1,filas:{[A]:{injustificadas:20,justificadas:10}}},{modulo:'1279',ev:2,filas:{[A]:{injustificadas:5,justificadas:5.95}}}];
ok('40,95 h: no supera', N.faltasHasta(m79,2,A,ctx).supera, false);
ctx.faltas[1].filas[A].justificadas=6;
ok('41 h: supera (cuentan también las justificadas)', N.faltasHasta(m79,2,A,ctx).supera, true);
ok('ev1 sin pérdida', N.notaEvaluacion(m79,1,A,ctx).boletinTexto, '6');
ok('ev2 con pérdida: NE', N.notaEvaluacion(m79,2,A,ctx).boletinTexto, 'NE');
ok('sin justificar acumuladas', N.faltasHasta(m79,2,A,ctx).injustificadas, 25);
// Sin libreta en la 1.ª ev: boletín NE y los RA con prácticas quedan pendientes en la final
ctx=todoMod(m79,()=>6);
ctx.libretas=[{grupo:'G2',ev:1,filas:{[A]:{entregada:false}}}];
ok('sin libreta: ev1 NE', N.notaEvaluacion(m79,1,A,ctx).boletinTexto, 'NE');
ok('sin libreta: ev2 normal', N.notaEvaluacion(m79,2,A,ctx).boletinTexto, '6');
const fl=N.notaFinal(m79,A,ctx);
ok('sin libreta: la final queda sin calcular', fl.fcReal, null);
ctx.libretas[0].filas[A]={entregada:true,apartados:[6,6,6,6,6]};
ok('la entrega después: vuelve la nota', N.notaEvaluacion(m79,1,A,ctx).boletinTexto, '6');
// Nota final
ctx=todoMod(m79,()=>6);
let f=N.notaFinal(m79,A,ctx);
ok('FC real todo 6', f.fcReal, 6); ok('FC boletín', f.fcBoletin, 6); ok('sin FE: caso', f.caso, 'faltaFE');
ctx.finales=[{modulo:'1279',filas:{[A]:{fe:8}}}];
f=N.notaFinal(m79,A,ctx); ok('FE 8: 0,8·6 + 0,2·8 = 6,4 → 6', f.propuesta, 6); ok('caso general', f.caso, 'general');
ctx.finales[0].filas[A].fe=4; ok('FE 4: caso A', N.notaFinal(m79,A,ctx).caso, 'A');
ctx.finales[0].filas[A].fe=3; f=N.notaFinal(m79,A,ctx); ok('FE 3: caso B', f.caso, 'B'); ok('B: 0,8·6+0,2·3 = 5,4 → 5', f.propuesta, 5);
ctx.finales[0].filas[A].fe='exento'; f=N.notaFinal(m79,A,ctx); ok('exento: caso E', f.caso, 'E'); ok('exento: nota = FC', f.propuesta, 6);
ctx.finales[0].filas[A].fe='nocursa'; ok('no cursa: NE', N.notaFinal(m79,A,ctx).propuesta, 'NE');
// FC con RA < 5 y recuperación
ctx=todoMod(m79,(c)=>c.ra==='RA4'?3:8); ctx.finales=[{modulo:'1279',filas:{[A]:{fe:10}}}];
f=N.notaFinal(m79,A,ctx); ok('RA4 = 3: FC boletín máx 4', f.fcBoletin, 4); ok('caso D', f.caso, 'D');
ok('D: 0,8·7 + 0,2·10 = 7,6 → máx 5', f.propuesta, 5);
ctx.finales[0].filas[A].rec={RA4:6};
f=N.notaFinal(m79,A,ctx); ok('recupera RA4 con 6: FC real', f.fcReal, 7.6); ok('FC boletín', f.fcBoletin, 8); ok('recuperados', f.recuperados, 1);
ok('propuesta 0,8·7,6 + 2 = 8,08 → 8', f.propuesta, 8);
// FC ≤ 3: caso C
ctx=todoMod(m79,()=>2); ctx.finales=[{modulo:'1279',filas:{[A]:{fe:10}}}];
f=N.notaFinal(m79,A,ctx); ok('FC 2: caso C', f.caso, 'C'); ok('C: máx 4', f.propuesta, 4);
// Ajuste de actitud final: manual; los de las evaluaciones no cuentan solos
ctx=todoMod(m79,()=>6); ctx.ajustes=[{modulo:'1279',ev:1,filas:{[A]:1}}];
ok('ajuste de evaluación no entra en la final', N.notaFinal(m79,A,ctx).fcReal, 6);
ctx.finales=[{modulo:'1279',filas:{[A]:{ajuste:0.3}}}];
ok('ajuste final manual +0,3', N.notaFinal(m79,A,ctx).fcReal, 6.3);
ctx.finales[0].filas[A].ajuste=-5;
ok('ajuste final limitado a −1', N.notaFinal(m79,A,ctx).fcReal, 5);
// Mención honorífica
ctx=todoMod(m79,()=>10); ctx.finales=[{modulo:'1279',filas:{[A]:{fe:10}}}];
ok('todo 10: candidato MH', N.notaFinal(m79,A,ctx).candidatoMH, true);
ctx.finales[0].filas[A].rec={RA1:10};
ok('con un RA recuperado: no es candidato', N.notaFinal(m79,A,ctx).candidatoMH, false);
// Incompleta
ctx=todoMod(m79,(c)=>c.ra==='RA5'?null:6); ctx.practicas=ctx.practicas.filter(p=>Object.values(p.filas)[0].valor!==null); ctx.calificaciones=ctx.calificaciones.filter(c=>Object.values(c.filas)[0].notas[c.ces[0]]!==null);
f=N.notaFinal(m79,A,ctx); ok('sin RA5: FC sin calcular', f.fcReal, null); ok('incompleta', f.completa, false);

// ---------- Nota del encargado en la práctica (07-12-2026) ----------
ctx={apartadosLibreta, practicas:[prac('a',C2d,{valor:6,valorEnc:8}),prac('b',C2d,{valor:7})]};
ok('práctica con nota tuya 6 y del encargado 8 → 7; con otra de 7 → CE 7', N.notaCE(m79,ce(m79,'2.d'),A,ctx).valor, 7);
ok('solo nota del encargado: cuenta esa', N.valorPractica({valorEnc:9}).valor, 9);
ok('falta: el encargado no cambia el 0', N.valorPractica({asiste:'falta',valorEnc:9}).valor, 0);

// ---------- Nota por apartados ----------
// 1279: CE de la 1.ª ev. de cada instrumento
const ev1 = (ins)=>m79.ce.find(c=>c.ev===1&&c.instrumento===ins).codigo;
const pe1=ev1('PE'), pp1=ev1('PP'), tp1=ev1('TP');
const pe2=m79.ce.find(c=>c.ev===2&&c.instrumento==='PE').codigo;
const CP=[{modulo:'1279',codigo:pp1}];
const base = () => ({ apartadosLibreta,
  calificaciones:[
    {id:'c1',instrumento:'PE',modulo:'1279',ces:[pe1],notaUnica:true,examen:'ex1',filas:{[A]:{examen:6,notas:{[pe1]:6}}}},
    {id:'c2',instrumento:'PE',modulo:'1279',ces:[pe1],filas:{[A]:{notas:{[pe1]:8}}}},
    {id:'c3',instrumento:'PE',modulo:'1279',ces:[pe2],filas:{[A]:{notas:{[pe2]:1}}}},
    {id:'c4',instrumento:'PE',modulo:'1279',ces:[pe1],examen:'exR',notaUnica:true,filas:{[A]:{examen:2}}},
    {id:'c5',instrumento:'TP',modulo:'1279',ces:[tp1],filas:{[A]:{notas:{[tp1]:9}}}},
  ],
  examenes:[{id:'ex1',tipo:'examen',modulo:'1279',ev:1,clase:'parcial',preguntas:[{ce:pe1},{ce:pe2}]},{id:'exR',tipo:'examen',modulo:'1279',ev:1,clase:'recuperacion',preguntas:[]}],
  practicas:[prac('a',CP,{valor:6,valorEnc:8}),prac('b',CP,{rol:'encargado',items:[5,5,5,5,5]}),prac('c',CP,{asiste:'justificada'})],
  libretas:[{grupo:'G2',ev:1,filas:{[A]:{entregada:true,apartados:[10,10,5,5,5]}}}],
});
ctx=base();
let ap=N.notaApartados(m79,1,A,ctx);
const parte=(id)=>ap.partes.find(p=>p.id===id);
ok('examen: media de las PE de la 1.ª (6 y 8), sin la de la 2.ª ni la recuperación', parte('examen').valor, 7);
ok('examen: CE valorados del examen de la app = los de sus preguntas', parte('examen').items[0].ces.join(','), [pe1,pe2].filter((x,i,a)=>a.indexOf(x)===i).sort((x,y)=>m79.ce.findIndex(c=>c.codigo===x)-m79.ce.findIndex(c=>c.codigo===y)).join(','));
// prácticas: (7×1 + 5×2 + 9×1)/4 = 6,5
ok('prácticas: media(6,8)=7 ×1, encargado 5 ×2, justificada 5 ×1, trabajo 9 ×1 → 6,2', parte('practicas').valor, 6.2);
ok('libreta: 10,10,5,5,5 al 20 % → 7', parte('libreta').valor, 7);
ok('actitud sin nota: vacía', parte('actitud').valor, null);
// provisional sin actitud: (7×.45+6,5×.2+7×.2)/.85
ok('sin actitud: provisional sobre lo que hay', ap.real, Math.round((7*.45+6.2*.2+7*.2)/.85*100)/100);
ok('sin actitud: no completa', ap.completa, false);
ctx.apartados=[{modulo:'1279',ev:1,filas:{[A]:{actitud:{nota:8}}}}];
ap=N.notaApartados(m79,1,A,ctx);
ok('completa: 7×0,45 + 6,2×0,2 + 7×0,2 + 8×0,15 = 6,99', ap.real, 6.99);
ok('boletín 7', ap.boletinTexto, '7');
ctx.apartados[0].filas[A].examen={nota:9,aclaracion:'Revisada la pregunta 12'};
ap=N.notaApartados(m79,1,A,ctx);
ok('nota a mano del examen sustituye a la calculada', parte('examen').valor, 9);
ok('guarda la calculada al lado', parte('examen').calculada, 7);
ok('aclaración', parte('examen').aclaracion, 'Revisada la pregunta 12');
ok('total con el examen a mano: 7,89', ap.real, 7.89);
ok('boletín 8 (7,95 redondea arriba)', ap.boletin, 8);
// libreta no entregada → NE (imprescindible)
ctx.libretas[0].filas[A]={entregada:false};
ap=N.notaApartados(m79,1,A,ctx);
ok('libreta no entregada: NE', ap.boletinTexto, 'NE');
ctx.apartados[0].filas[A].libreta={nota:3,aclaracion:'Entregada tarde'};
ap=N.notaApartados(m79,1,A,ctx);
ok('libreta no entregada aunque tenga nota a mano: sigue sin nota', ap.boletinTexto, 'NE');
// faltas
ctx.faltas=[{modulo:'1279',ev:1,filas:{[A]:{injustificadas:50}}}];
ok('más del 30 % de faltas: NE', N.notaApartados(m79,1,A,ctx).boletinTexto, 'NE');
// qué va al boletín
ctx=base(); ctx.apartados=[{modulo:'1279',ev:1,filas:{[A]:{actitud:{nota:8}}}}];
let b=N.notaBoletin(m79,1,A,ctx);
ok('por defecto el boletín es el de CE/RA', b.modelo, 'ce');
ok('…y su nota es la de CE/RA', b.real, b.ce.real);
ctx.apartados[0].boletin='apartados';
b=N.notaBoletin(m79,1,A,ctx);
ok('elegido apartados: boletín por apartados', b.real, 6.99);
ok('…y sigue dando la de CE/RA para comparar', b.ce.real, N.notaEvaluacion(m79,1,A,ctx).real);
// práctica común de dos módulos (1274 y 1276): cuenta en cada módulo según la evaluación de sus CE
const pp74=m74.ce.find(c=>c.ev===1&&c.instrumento==='PP').codigo, pp76=m76.ce.find(c=>c.ev===2&&c.instrumento==='PP')?.codigo;
if (pp76) {
  const B='ALUPRIGASA1';
  const pc={fecha:'x',ces:[{modulo:'1274',codigo:pp74},{modulo:'1276',codigo:pp76}],filas:{[B]:{valor:6}}};
  ctx={apartadosLibreta,practicas:[pc]};
  ok('práctica común: en 1274 cuenta en la 1.ª', N.notaApartados(m74,1,B,ctx).partes[1].valor, 6);
  ok('práctica común: en 1276 no cuenta en la 1.ª', N.notaApartados(m76,1,B,ctx).partes[1].valor, null);
  ok('práctica común: en 1276 cuenta en la 2.ª', N.notaApartados(m76,2,B,ctx).partes[1].valor, 6);
}

// ---------- Nota final por apartados (07-12-2026) ----------
{
  const pe1b=m79.ce.find(c=>c.ev===1&&c.instrumento==='PE').codigo, pe2b=m79.ce.find(c=>c.ev===2&&c.instrumento==='PE').codigo;
  const pp1b=m79.ce.find(c=>c.ev===1&&c.instrumento==='PP').codigo, pp2b=m79.ce.find(c=>c.ev===2&&c.instrumento==='PP').codigo;
  const mk=()=>({apartadosLibreta,
    examenes:[{id:'e1',ev:1,clase:'parcial',preguntas:[]},{id:'e2',ev:2,clase:'parcial',preguntas:[]},{id:'r1',ev:1,clase:'recuperacion',preguntas:[]}],
    calificaciones:[
      {id:'a',instrumento:'PE',modulo:'1279',ces:[pe1b],examen:'e1',notaUnica:true,fecha:'2026-12-01',filas:{[A]:{examen:3}}},
      {id:'b',instrumento:'PE',modulo:'1279',ces:[pe2b],examen:'e2',notaUnica:true,fecha:'2027-03-01',filas:{[A]:{examen:8}}},
    ],
    practicas:[prac('x',[{modulo:'1279',codigo:pp1b}],{valor:7}),prac('y',[{modulo:'1279',codigo:pp2b}],{valor:4})],
    libretas:[{grupo:'G2',ev:1,filas:{[A]:{entregada:true,apartados:[6,6,6,6,6]}}},{grupo:'G2',ev:2,filas:{[A]:{entregada:true,apartados:[8,8,8,8,8]}}}],
    apartados:[{modulo:'1279',ev:1,filas:{[A]:{actitud:{nota:5}}}},{modulo:'1279',ev:2,filas:{[A]:{actitud:{nota:7},cifeafarm:{nota:8}}}}],
  });
  let c=mk(), fa=N.notaFinalApartados(m79,A,c);
  // ev1: 3×.45+7×.2+6×.2+5×.15=4,7 · ev2 (reparto nuevo): 8×.45+4×.2+8×.1+8×.1+7×.15=7,05 · media 5,875 → 5,88
  ok('final apartados: ev1 4,7', fa.evs[0].real, 4.7);
  ok('final apartados: ev2 7,05', fa.evs[1].real, 7.05);
  ok('final apartados: media de las evaluaciones 5,88', fa.real, 5.88);
  ok('final apartados: boletín 6', fa.boletinTexto, '6');
  ok('sin nota mínima de examen: con un 3 en el examen la ev1 da 4,7 sin tope', fa.evs[0].real, 4.7);
  c.calificaciones.push({id:'c',instrumento:'PE',modulo:'1279',ces:[pe1b],examen:'r1',notaUnica:true,fecha:'2027-06-01',filas:{[A]:{examen:6}}});
  fa=N.notaFinalApartados(m79,A,c);
  ok('recuperación del examen de la 1.ª sustituye al 3', fa.evs[0].partes[0].valor, 6);
  ok('…y no toca el examen aprobado de la 2.ª', fa.evs[1].partes[0].valor, 8);
  ok('la recuperación no cambia la nota de la evaluación', N.notaApartados(m79,1,A,c).real, 4.7);
  c.calificaciones.push({id:'d',instrumento:'EXP',modulo:'1279',ces:[pp2b],fecha:'2027-06-02',filas:{[A]:{notas:{[pp2b]:6}}}});
  fa=N.notaFinalApartados(m79,A,c);
  ok('examen práctico sustituye a las prácticas suspensas (4 → 6)', fa.evs[1].partes[1].valor, 6);
  ok('…y no a las aprobadas (7)', fa.evs[0].partes[1].valor, 7);
  c.finales=[{modulo:'1279',filas:{[A]:{recAp:{1:{examen:9}}}}}];
  ok('recuperación a mano manda', N.notaFinalApartados(m79,A,c).evs[0].partes[0].valor, 9);
  c=mk(); c.libretas[1].filas[A]={entregada:false};
  fa=N.notaFinalApartados(m79,A,c);
  ok('sin libreta en la 2.ª: sin nota final', fa.real, null);
  ok('…dice qué falta', fa.boletinTexto, 'Sin libreta');
  c.apartados[1].filas[A].libreta={nota:5};
  ok('sin libreta: la nota a mano de la libreta ya no la salva', N.notaApartados(m79,2,A,c).boletinTexto, 'NE');
}

// Examen teórico: calificación de un examen sin notaUnica ni CE (versiones antiguas) y examen sin evaluación guardada
{
  const c = base();
  c.calificaciones = [{id:'v1',instrumento:'PE',modulo:'1279',ces:[],examen:'ex1',filas:{[A]:{examen:7.81,notas:{}}}}];
  ok('examen teórico: cuenta la nota del examen aunque la calificación no tenga notaUnica ni CE', N.notaApartados(m79,1,A,c).partes.find(p=>p.id==='examen').valor, 7.81);
  c.calificaciones = [{id:'v2',instrumento:'PE',modulo:'1279',ces:[pe1],notaUnica:true,examen:'exS',filas:{[A]:{examen:5.19}}}];
  c.examenes = [...c.examenes, {id:'exS',tipo:'examen',modulo:'1279',clase:'parcial',preguntas:[]}];
  ok('examen teórico: si el examen no tiene evaluación, se toma la de sus CE', N.notaApartados(m79,1,A,c).partes.find(p=>p.id==='examen').valor, 5.19);
  c.correcciones = [];
  c.calificaciones = [];
  ok('diagnóstico: examen sin tablillas', N.diagnosticoExamenes(m79,1,c).some(d=>d.motivo.includes('tablillas')), true);
}

// Calificación de un examen cambiada a mano a «Examen práctico final»: sigue siendo examen teórico
{
  const datos = { calificacion: [{id:'w1',instrumento:'EXP',modulo:'1279',ces:[pp1],examen:'ex1',filas:{[A]:{examen:6.59,notas:{[pp1]:6.59}}}}], examen: base().examenes };
  const c = { ...N.contexto((t) => datos[t] || []), apartadosLibreta };
  ok('calificación de examen como EXP: cuenta como examen teórico', N.notaApartados(m79,1,A,c).partes.find(p=>p.id==='examen').valor, 6.59);
  ok('…y no sustituye a las prácticas del CE PP', N.notaCE(m79, m79.ce.find(x=>x.codigo===pp1), A, c).estado !== 'Examen práctico', true);
}

// Encargado con dos valoraciones (13-12-2026): la de Luis y la de Claude al leer el informe; cuenta la media, ×2
{
  const f1 = { rol: 'encargado', items: [8, 8, 8, 8, 8], itemsClaude: [6, 6, 7, 7, 4] };
  ok('encargado: media de tu nota (8) y la de Claude (6) = 7', N.notaEncargadoDia(f1), 7);
  ok('encargado: cuenta doble', N.valorPractica(f1).peso, 2);
  ok('encargado: solo Claude', N.notaEncargadoDia({ rol: 'encargado', itemsClaude: [5, 5, 5, 5, 10] }), 6);
  ok('encargado: ítems de Claude incompletos no cuentan', N.notaEncargadoDia({ rol: 'encargado', items: [9, 9, 9, 9, 9], itemsClaude: [5, null, 5, 5, 5] }), 9);
  ok('falta justificada = 5 con peso 1', [N.valorPractica({ asiste: 'justificada' }).valor, N.valorPractica({ asiste: 'justificada' }).peso].join(), '5,1');
}

// Prácticas, libreta y actitud comunes en 1.º (14-12-2026): 1274 y 1276 comparten prácticas y actitud
{
  const B='ALUPRIGASA1';
  const g74 = { ...P.modulos.find(m=>m.codigo==='1274'), practicasComunes: true };
  const g76 = { ...P.modulos.find(m=>m.codigo==='1276'), practicasComunes: true };
  const ev1_74 = g74.ce.find(c=>c.instrumento==='PP' && c.ev===1).codigo;
  const ev2_76 = g76.ce.find(c=>c.instrumento==='PP' && c.ev===2).codigo;
  const pr = (id, modulos, ces, valor) => ({ id, fecha:id, modulos, ces, filas:{[B]:{valor}} });
  const practicas = [pr('p1',['1274'],[{modulo:'1274',codigo:ev1_74}],8), pr('p2',['1276'],[{modulo:'1276',codigo:ev2_76}],4), pr('p3',['1276'],[],10)];
  const c = { apartadosLibreta, modulos:[g74,g76], practicas, calificaciones:[], libretas:[], apartados:[{modulo:'1274',ev:1,filas:{[B]:{actitud:{nota:7,aclaracion:'x'}}}}] };
  const parte = (m, ev, id) => N.notaApartados(m, ev, B, c).partes.find(p=>p.id===id);
  ok('práctica marcada solo 1274 cuenta en prácticas de 1276 (1.ª ev)', parte(g76,1,'practicas').calculada, 8);
  ok('práctica de 1276 con CE de 2.ª ev cuenta en 1274 2.ª ev', parte(g74,2,'practicas').calculada, 4);
  ok('práctica sin CE no cuenta', parte(g74,1,'practicas').items.length, 1);
  ok('actitud puesta en 1274 vale en 1276', parte(g76,1,'actitud').valor, 7);
  ok('…con su aclaración', parte(g76,1,'actitud').aclaracion, 'x');
  c.apartados.push({modulo:'1276',ev:1,filas:{[B]:{actitud:{nota:5}}}});
  ok('si 1276 tiene la suya, vale la suya', parte(g76,1,'actitud').valor, 5);
  // sin la marca, cada módulo va por su lado (como antes)
  const s74 = { ...g74, practicasComunes:false }, s76 = { ...g76, practicasComunes:false };
  const c2 = { ...c, modulos:[s74,s76], apartados:[c.apartados[0]] };
  ok('sin marcar comunes: la de 1274 no cuenta en 1276', N.notaApartados(s76,1,B,c2).partes.find(p=>p.id==='practicas').calculada, null);
  ok('sin marcar comunes: la actitud no se comparte', N.notaApartados(s76,1,B,c2).partes.find(p=>p.id==='actitud').valor, null);
  ok('modulosComunes', N.modulosComunes('1276',[g74,g76,m79]).join(), '1274,1276');
}

console.log(fallos? `\n${fallos} FALLOS` : '\nTodas las pruebas correctas');
