import {officialScore} from './match-claims';
import type {Tournament,Match} from './types';
import {standings,stableId,pairings} from './engine';
export const stageName=(size:number)=>({2:'Final',4:'Semifinales',8:'Cuartos de final',16:'Octavos de final',32:'Dieciseisavos'}[size]||'Eliminatorias');
export function roundLabel(t:Pick<Tournament,'settings'|'matches'>,round:number){const matches=t.matches.filter(m=>m.round===round);if(matches.some(m=>m.thirdPlace))return 'Tercer puesto y final';const m=matches[0];return m?.kind==='playoff'?stageName((t.settings.playoffs?.size||2)/2**(m.playoffStage||0)):`Fecha ${round}`;}
export function penaltyLabel(m:Match){return m.kind==='playoff'&&m.homeScore===m.awayScore&&m.homePenalties!=null&&m.awayPenalties!=null?`Penales: ${m.homePenalties} – ${m.awayPenalties}`:'';}
export function leagueComplete(t:Tournament){const ms=t.matches.filter(m=>m.kind!=='playoff');return ms.length>0&&ms.every(m=>m.status==='finished'&&m.published);}
export function playoffSeeds(t:Tournament){
 const cfg=t.settings.playoffs;
 if(!cfg?.enabled)return [];
 if(cfg.size>t.entrants.length)throw Error('La cantidad de clasificados supera los equipos inscriptos.');
 const quota=cfg.size/t.settings.groups;
 if(cfg.seeding==='cross'&&cfg.size%t.settings.groups)throw Error('Los clasificados deben repartirse por igual entre las zonas. Ajustá la instancia inicial o elegí tabla general.');
 const rank=(input:Tournament)=>{
  if(cfg.seeding==='overall')return standings(input,true).slice(0,cfg.size).map((r,i)=>({id:r.id,label:`${i+1}° Tabla general`}));
  const rows=standings(input);
  const groups=Array.from({length:t.settings.groups},(_,g)=>rows.filter(r=>r.group===g));
  if(groups.some(group=>group.length<quota))throw Error('Una zona no tiene suficientes equipos para esa cantidad de clasificados.');
  return Array.from({length:quota},(_,position)=>groups.map((group,index)=>({
   id:group[position].id,label:`${position+1}° Zona ${String.fromCharCode(65+index)}`
  }))).flat();
 };
 const ids=t.entrants.map(e=>e.id);
 const lotOrder=t.settings.lotOrder;
 const usesDraw=t.settings.tieBreakers.includes('draw')&&(cfg.seeding==='cross'||t.settings.customStandings);
 if(leagueComplete(t)&&usesDraw&&(!lotOrder||ids.some(id=>!lotOrder.includes(id)))){
  // Opposite draw orders reverse every cohort that reaches the drawing criterion.
  const byDraw=(order:string[])=>rank({...t,access:undefined,settings:{...t.settings,lotOrder:order}});
  const first=byDraw(ids),last=byDraw([...ids].reverse());
  if(first.some((seed,index)=>seed.id!==last[index].id))throw Error('Realizá y guardá el sorteo de posiciones antes de definir los clasificados.');
 }
 return rank(t);
}
export function bracketOrder(size:number):number[]{let order=[1,2];for(let n=4;n<=size;n*=2)order=order.flatMap(i=>[i,n+1-i]);return order;}
export function matchWinner(m:Match){if(officialScore(m).awarded)return m.claim!.claimantId;if(m.status!=='finished'||m.homeScore===null||m.awayScore===null)return null;return m.homeScore>m.awayScore?m.home:m.awayScore>m.homeScore?m.away:m.kind==='playoff'&&m.homePenalties!=null&&m.awayPenalties!=null?(m.homePenalties>m.awayPenalties?m.home:m.awayPenalties>m.homePenalties?m.away:null):null;}
export function nextPlayoffMatches(t:Tournament):Match[]{
 const config=t.settings.playoffs;
 if(!config?.enabled)throw Error('Activá las eliminatorias en Configuración.');
 if(!leagueComplete(t))throw Error('Completá y publicá los resultados de la fase inicial para definir los clasificados.');
 const existing=t.matches.filter(m=>m.kind==='playoff'&&!m.thirdPlace);
 const stage=existing.length?Math.max(...existing.map(m=>m.playoffStage??0))+1:0;
 const leagueRounds=Math.max(...pairings(t.entrants,t.settings).map(m=>m.round));
 const makeMatch=(home:string,away:string,index:number):Match=>({
  id:stableId(`${t.id}:playoff:${stage}:${index}`),home,away,round:leagueRounds+stage+1,
  group:null,kind:'playoff',playoffStage:stage,pitch:'',slot:-1,startsAt:'',status:'scheduled',
  homeScore:null,awayScore:null,locked:false,events:[],note:'',published:false
 });
 if(!existing.length){
  const seeds=playoffSeeds(t);
  const order=bracketOrder(config.size);
  return Array.from({length:order.length/2},(_,i)=>makeMatch(seeds[order[i*2]-1].id,seeds[order[i*2+1]-1].id,i));
 }
 const previous=existing.filter(m=>m.playoffStage===stage-1);
 if(previous.length===1)throw Error('La final ya está generada.');
 let winners=previous.map(m=>{
  const winner=matchWinner(m);
  if(!winner||!m.published)throw Error('Completá y publicá la instancia anterior. En caso de empate, completá la definición por penales.');
  return winner;
 });
 if(config.semifinalsByPoints&&previous.length===4){
  const ranked=standings(t,true).filter(team=>winners.includes(team.id)).sort((a,b)=>b.points-a.points);
  winners=bracketOrder(4).map(position=>ranked[position-1].id);
 }
 const matches=Array.from({length:winners.length/2},(_,i)=>makeMatch(winners[i*2],winners[i*2+1],i));
 if(config.thirdPlace&&previous.length===2){
  const losers=previous.map((match,index)=>match.home===winners[index]?match.away:match.home);
  matches.unshift({...makeMatch(losers[0],losers[1],1),thirdPlace:true});
 }
 return matches;
}
export function projectedPlayoffMatches(t:Tournament):Match[]{
 if(!t.settings.playoffs?.enabled||!leagueComplete(t))return [];
 try{return nextPlayoffMatches(t);}catch{return [];}
}
export function validatePlayoffs(t:Tournament){const actual=t.matches.filter(m=>m.kind==='playoff');if(!actual.length)return;if(!t.settings.playoffs?.enabled)throw Error('Las eliminatorias no están habilitadas.');let working={...t,matches:t.matches.filter(m=>m.kind!=='playoff')};const stages=[...new Set(actual.map(m=>m.playoffStage))].sort((a,b)=>(a??0)-(b??0));for(let stage=0;stage<stages.length;stage++){if(stages[stage]!==stage)throw Error('Las instancias eliminatorias no son consecutivas.');const expected=nextPlayoffMatches(working),current=actual.filter(m=>m.playoffStage===stage);if(current.length!==expected.length||expected.some(e=>!current.some(m=>m.id===e.id&&m.home===e.home&&m.away===e.away&&m.round===e.round&&Boolean(m.thirdPlace)===Boolean(e.thirdPlace))))throw Error('Los cruces no coinciden con los clasificados o ganadores anteriores.');working={...working,matches:[...working.matches,...expected.map(e=>current.find(m=>m.id===e.id)!)]};}}
