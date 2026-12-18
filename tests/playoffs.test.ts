import {test} from 'node:test';
import assert from 'node:assert/strict';
import {uid,defaultSettings,type Tournament,type Match} from '../lib/types';
import {pairings,schedule,standings,validateFixture} from '../lib/engine';
import {nextPlayoffMatches,validatePlayoffs,playoffSeeds,matchWinner} from '../lib/playoffs';
import {tournamentSchema} from '../lib/validation';
function teams(sizes:number[]){return sizes.flatMap((n,group)=>Array.from({length:n},(_,i)=>({id:uid(),name:`Equipo ${group}-${i}`,group,players:[]})));}
for(const sizes of [[5,6],[3,4],[5,5,5],[3],[2,2]])test(`igual cantidad con zonas ${sizes}`,()=>{const es=teams(sizes),s={...defaultSettings,groups:sizes.length,equalMatches:true,autoSchedule:true,roundCalendar:[]};const ms=pairings(es,s);const counts=es.map(e=>ms.filter(m=>m.home===e.id||m.away===e.id).length);assert.equal(new Set(counts).size,1);for(const round of new Set(ms.map(m=>m.round))){const ids=ms.filter(m=>m.round===round).flatMap(m=>[m.home,m.away]);assert.equal(new Set(ids).size,ids.length);}assert.deepEqual(pairings(es,s),ms);assert.deepEqual(validateFixture(schedule(ms,s).matches,s),[]);});
function tournament():Tournament{const entrants=teams([4,4]);const settings={...defaultSettings,autoSchedule:true,roundCalendar:[],playoffs:{enabled:true,size:8,seeding:'cross' as const}};const matches=schedule(pairings(entrants,settings),settings).matches.map((m,i)=>({...m,status:'finished' as const,published:true,homeScore:i%3+1,awayScore:0}));return {id:uid(),name:'Copa',slug:'copa',season:'2026',category:'Primera',description:'',rules:'',status:'draft',version:1,demo:true,entrants,settings,matches};}
function finish(ms:Match[]):Match[]{return ms.map(m=>({...m,status:'finished',published:true,homeScore:1,awayScore:0}));}
test('cuartos cruzan A1 con B4 y forman semifinal y final según ganadores',()=>{let t=tournament();const seeds=playoffSeeds(t),q=nextPlayoffMatches(t);assert.equal(q.length,4);assert.equal(q[0].home,seeds[0].id);assert.equal(q[0].away,seeds[7].id);t={...t,matches:[...t.matches,...finish(q)]};assert.doesNotThrow(()=>validatePlayoffs(t));const semi=nextPlayoffMatches(t);assert.equal(semi.length,2);assert.equal(semi[0].home,q[0].home);assert.equal(semi[0].away,q[1].home);t={...t,matches:[...t.matches,...finish(semi)]};const final=nextPlayoffMatches(t);assert.equal(final.length,1);t={...t,matches:[...t.matches,...finish(final)]};assert.doesNotThrow(()=>validatePlayoffs(t));assert.equal(matchWinner(t.matches.at(-1)!),final[0].home);assert.throws(()=>nextPlayoffMatches(t),/final/);});
test('las eliminatorias no alteran posiciones de zona',()=>{const t=tournament(),before=standings(t);const q=finish(nextPlayoffMatches(t));assert.deepEqual(standings({...t,matches:[...t.matches,...q]}),before);});
test('rechaza cruces adulterados y avanzar antes de completar la instancia',()=>{const t=tournament(),q=nextPlayoffMatches(t);assert.throws(()=>nextPlayoffMatches({...t,matches:[...t.matches,...q]}),/instancia anterior/);assert.throws(()=>validatePlayoffs({...t,matches:[...t.matches,{...q[0],home:t.entrants.find(e=>![q[0].home,q[0].away].includes(e.id))!.id},...q.slice(1)]}),/cruces/);const incomplete={...t,matches:t.matches.map((m,i)=>i===0?{...m,status:'scheduled' as const}:m)};assert.throws(()=>nextPlayoffMatches(incomplete),/fase inicial/);});
test('empate eliminatorio requiere ganador y permite clasificar por desempate',()=>{const t=tournament(),m={...nextPlayoffMatches(t)[0],status:'finished' as const,homeScore:0,awayScore:0};assert.equal(matchWinner(m),null);assert.equal(matchWinner({...m,winnerId:m.away}),null);assert.equal(matchWinner({...m,homePenalties:3,awayPenalties:4}),m.away);assert.equal(tournamentSchema.safeParse({...t,matches:[m]}).success,false);assert.equal(tournamentSchema.safeParse({...t,matches:[{...m,winnerId:m.away,homePenalties:3,awayPenalties:4}]}).success,true);});
test('configuración incompatible informa que debe ajustarse clasificación',()=>{const t=tournament();assert.throws(()=>playoffSeeds({...t,settings:{...t.settings,playoffs:{enabled:true,size:16,seeding:'cross'}}}),/supera/);assert.equal(playoffSeeds({...t,settings:{...t.settings,playoffs:{enabled:true,size:4,seeding:'overall'}}}).length,4);});

test('cuartos se calculan sin sorteo cuando los criterios previos definen todos los cruces',()=>{
 const t=tournament();
 t.settings={...t.settings,tieBreakers:['points','difference','goals','draw'],lotOrder:undefined};
 const strength=(id:string)=>t.entrants.findIndex(e=>e.id===id);
 t.matches=t.matches.map(m=>({...m,homeScore:strength(m.home)>strength(m.away)?1:0,awayScore:strength(m.away)>strength(m.home)?1:0}));
 assert.equal(nextPlayoffMatches(t).length,4);
});

test('un empate que cambia los cruces sigue requiriendo un sorteo guardado',()=>{
 const t=tournament();
 t.settings={...t.settings,tieBreakers:['points','draw'],lotOrder:undefined};
 t.matches=t.matches.map(m=>({...m,homeScore:0,awayScore:0}));
 assert.throws(()=>nextPlayoffMatches(t),/sorteo/);
 t.settings.lotOrder=t.entrants.map(e=>e.id);
 assert.equal(nextPlayoffMatches(t).length,4);
});

test('el PDF de cruces se exporta antes de programar los cuartos y respeta partidos guardados',async()=>{
 const {createPlayoffPdf}=await import('../lib/fixture-pdf');
 const {PDFDocument}=await import('pdf-lib');
 const t=tournament();
 const projected=await PDFDocument.load(await createPlayoffPdf(t));
 assert.match(projected.getTitle()!,/Cruces eliminatorios/);
 assert.equal(projected.getPageCount(),1);
 t.matches.push(...nextPlayoffMatches(t));
 const saved=await PDFDocument.load(await createPlayoffPdf(t));
 assert.equal(saved.getPageCount(),1);
});

test('proyecta semifinales y final solo al guardar todos los resultados, incluidos penales',async()=>{
 const {projectedPlayoffMatches}=await import('../lib/playoffs');
 const t=tournament(),q=finish(nextPlayoffMatches(t));
 q[0]={...q[0],homeScore:1,awayScore:1,homePenalties:2,awayPenalties:4,published:false};
 t.matches.push(...q);
 assert.equal(projectedPlayoffMatches(t).length,0);
 q[0].published=true;
 const semifinals=projectedPlayoffMatches(t);
 assert.equal(semifinals.length,2);
 assert.equal(semifinals[0].home,q[0].away);
 t.matches.push(...finish(semifinals));
 assert.equal(projectedPlayoffMatches(t).length,1);
 t.matches.push(...finish(projectedPlayoffMatches(t)));
 assert.equal(projectedPlayoffMatches(t).length,0);
});

test('las semifinales por puntos cruzan al mejor con el peor de los ganadores de cuartos',()=>{
 const t=tournament();
 t.settings.playoffs={...t.settings.playoffs!,semifinalsByPoints:true};
 const quarters=nextPlayoffMatches(t);
 const ranking=standings(t,true);
 const points=(id:string)=>ranking.find(team=>team.id===id)!.points;
 const played=quarters.map((m,i)=>({...m,status:'finished' as const,published:true,
  homeScore:i%2,awayScore:1-i%2}));
 t.matches.push(...played);
 const winners=ranking.filter(team=>played.some(m=>matchWinner(m)===team.id)).sort((a,b)=>b.points-a.points);
 const semi=nextPlayoffMatches(t);
 assert.deepEqual(semi.map(m=>[m.home,m.away]),[[winners[0].id,winners[3].id],[winners[1].id,winners[2].id]]);
 assert.equal(points(semi[0].home),Math.max(...winners.map(team=>team.points)));
 t.matches.push(...semi);
 assert.doesNotThrow(()=>validatePlayoffs(t));
});

test('third place uses the semifinal losers and shares a closing round with the final',()=>{
 const t=tournament();
 t.settings.playoffs={...t.settings.playoffs!,thirdPlace:true};
 t.matches.push(...finish(nextPlayoffMatches(t)));
 const semis=finish(nextPlayoffMatches(t));
 t.matches.push(...semis);
 const [third,final]=nextPlayoffMatches(t);
 assert.equal(third.thirdPlace,true);
 assert.deepEqual([third.home,third.away],semis.map(m=>m.away));
 assert.deepEqual([final.home,final.away],semis.map(m=>m.home));
 assert.equal(third.round,final.round);
 const day={round:third.round,date:'2026-12-17',startTime:'21:35'};
 const settings={...t.settings,roundCalendar:[day]};
 const scheduled=schedule([third,final],settings).matches;
 assert.deepEqual(scheduled.map(m=>[m.pitch,m.slot]),[[settings.pitches[0],0],[settings.pitches[0],1]]);
 assert.doesNotThrow(()=>validatePlayoffs({...t,matches:[...t.matches,...scheduled]}));
 assert.throws(()=>nextPlayoffMatches({...t,matches:[...t.matches,...finish(scheduled)]}),/final ya está generada/);
});
