import { Entrant, Match, Settings, Tournament } from './types';
// Pairing and resource allocation are intentionally independent pure engines.
const hash = (s:string) => {let h=2166136261; for(const c of s) h=Math.imul(h^c.charCodeAt(0),16777619); return h>>>0;};
export function stableId(s:string){const h=[0,1,2,3].map(i=>hash(s+':'+i).toString(16).padStart(8,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-4${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20)}`;}
export function pairings(entrants:Entrant[],s:Settings):Match[]{
 const groups=Array.from({length:s.groups},(_,g)=>entrants.filter(t=>t.group===g).map(t=>t.id));
 if(groups.some(g=>g.length<2))throw Error('Cada zona necesita al menos 2 equipos.');
 const schedules=groups.map(ids=>{const a:(string|null)[]=[...ids];if(a.length%2)a.push(null);const rounds:{pairs:string[][];bye:string|null}[]=[];for(let r=0;r<a.length-1;r++){const pairs:string[][]=[];let bye:string|null=null;for(let i=0;i<a.length/2;i++){const x=a[i],y=a[a.length-1-i];if(!x||!y)bye=x||y;else pairs.push(r%2?[y,x]:[x,y]);}rounds.push({pairs,bye});a.splice(1,0,a.pop()!);}return rounds;});
 const rounds=Math.max(...schedules.map(g=>g.length));const result:Match[]=[];const used=new Map<string,number>();
 function add(home:string,away:string,round:number,group:number|null,kind:Match['kind']){result.push({id:stableId(`${s.seed}:${home}:${away}:${round}:${kind}`),home,away,round,group,kind,pitch:'',slot:-1,startsAt:'',status:'scheduled',homeScore:null,awayScore:null,locked:false,events:[],note:'',published:false});}
 for(let leg=0;leg<s.legs;leg++)for(let r=0;r<rounds;r++){
 const byes:{id:string;group:number}[]=[];
 schedules.forEach((rs,g)=>{const rr=rs[r];if(!rr){if(!s.strictByes)groups[g].forEach(id=>byes.push({id,group:g}));return;}rr.pairs.forEach(([a,b])=>add(leg%2?b:a,leg%2?a:b,leg*rounds+r+1,g,'internal'));if(rr.bye)byes.push({id:rr.bye,group:g});});
 if(s.interzonal)while(byes.length>1){const a=byes.shift()!;const options=byes.map((b,i)=>({b,i,key:[a.id,b.id].sort().join(':'),cost:b.group===a.group?Infinity:(used.get([a.id,b.id].sort().join(':'))||0)})).sort((x,y)=>x.cost-y.cost||hash(x.key+s.seed)-hash(y.key+s.seed));if(!Number.isFinite(options[0].cost))continue;const b=byes.splice(options[0].i,1)[0];used.set(options[0].key,options[0].cost+1);add(a.id,b.id,leg*rounds+r+1,null,'interzonal');}
 }
 if(s.equalMatches){
 const degree=new Map(entrants.map(e=>[e.id,result.filter(m=>m.home===e.id||m.away===e.id).length]));
 let target=Math.max(...degree.values());while(entrants.length*target%2||Math.max(...entrants.map(e=>target-degree.get(e.id)!))>entrants.reduce((n,e)=>n+target-degree.get(e.id)!,0)/2)target++;
 const deficit=new Map(entrants.map(e=>[e.id,target-degree.get(e.id)!]));const extra:Match[]=[];let round=Math.max(...result.map(m=>m.round))+1;let occupied=new Set<string>();
 while([...deficit.values()].some(n=>n>0)){
 const pending=entrants.filter(e=>deficit.get(e.id)!>0).sort((a,b)=>deficit.get(b.id)!-deficit.get(a.id)!||a.id.localeCompare(b.id));const a=pending[0];
 const choices=pending.slice(1).sort((b,c)=>deficit.get(c.id)!-deficit.get(b.id)!||Number(b.group===a.group)-Number(c.group===a.group)||[...result,...extra].filter(m=>[m.home,m.away].includes(a.id)&&[m.home,m.away].includes(b.id)).length-[...result,...extra].filter(m=>[m.home,m.away].includes(a.id)&&[m.home,m.away].includes(c.id)).length||b.id.localeCompare(c.id));
 const b=choices[0];if(!b)throw Error('No se pudo equilibrar la cantidad de partidos. Revisá la distribución de equipos.');
 if(occupied.has(a.id)||occupied.has(b.id)){round++;occupied=new Set();}
 extra.push({id:stableId(`${s.seed}:balance:${a.id}:${b.id}:${round}`),home:a.id,away:b.id,round,group:null,kind:'interzonal',balance:true,pitch:'',slot:-1,startsAt:'',status:'scheduled',homeScore:null,awayScore:null,locked:false,events:[],note:'Partido compensatorio para igualar la cantidad de encuentros.',published:false});deficit.set(a.id,deficit.get(a.id)!-1);deficit.set(b.id,deficit.get(b.id)!-1);occupied.add(a.id);occupied.add(b.id);
 }
 result.push(...extra);
 }
 return result;
}
export function roundSlots(s:Settings,round:number,matches:Match[]):string[]{
 if(!s.autoSchedule)return s.slots;
 const day=s.roundCalendar?.find(d=>d.round===round);const start=day?.startTime||s.defaultStartTime||'19:00';
 const [h,min]=start.split(':').map(Number);const dayMatches=matches.filter(m=>m.round===round);const count=dayMatches.some(m=>m.thirdPlace)?2:Math.max(1,Math.ceil(dayMatches.length/s.pitches.length));
 const step=s.duration+(s.halftime||0)+s.buffer;
 return Array.from({length:count},(_,i)=>{const total=h*60+min+i*step;return `${String(Math.floor(total/60)%24).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;});
}
export function matchStart(s:Settings,round:number,slot:number,matches:Match[]):string{
 if(s.autoSchedule){const day=s.roundCalendar?.find(d=>d.round===round);if(!day?.date||!day.startTime)return '';const start=new Date(`${day.date}T${day.startTime}:00-03:00`);return new Date(start.getTime()+slot*(s.duration+(s.halftime||0)+s.buffer)*60000).toISOString();}
 const day=new Date(`${s.startDate}T12:00:00Z`);day.setUTCDate(day.getUTCDate()+(round-1)*s.intervalDays);return new Date(`${day.toISOString().slice(0,10)}T${s.slots[slot]}:00-03:00`).toISOString();
}
// Improve the complete fixture after assigning courts and reserving each zone's start.
function rotateTeamSlots(matches: Match[], settings: Settings) {
 const podiumRounds=new Set(matches.filter(match=>match.thirdPlace).map(match=>match.round));
 const lastSlotByRound = new Map<number,number>();
 for (const match of matches) lastSlotByRound.set(match.round,Math.max(match.slot,lastSlotByRound.get(match.round) ?? 0));
 const byTeam = new Map<string, Match[]>();
 const pools = new Map<string, Match[]>();
 for (const match of [...matches].sort((a,b)=>a.round-b.round)) {
  for (const team of [match.home,match.away]) {
   if (!byTeam.has(team)) byTeam.set(team,[]);
   byTeam.get(team)!.push(match);
  }
  if (match.locked || match.status==='finished' || podiumRounds.has(match.round)) continue;
  const key = JSON.stringify([match.round,match.pitch,match.group]);
  if (!pools.has(key)) pools.set(key,[]);
  pools.get(key)!.push(match);
 }
 function cost(teams: string[]) {
  let total = 0;
  for (const team of teams) {
   const counts = new Map<number,number>();
   let previous = -1;
   let closingCount = 0;
   let closedPrevious = false;
   for (const match of byTeam.get(team)!) {
    const count = counts.get(match.slot) || 0;
    total += count * 6 + (match.slot===previous ? 5 : 0);
    const closing = match.slot > 0 && match.slot === lastSlotByRound.get(match.round);
    if (closing) {
     total += closingCount * 16 + (closedPrevious ? 8 : 0);
     closingCount++;
    }
    closedPrevious = closing;
    counts.set(match.slot,count+1);
    previous = match.slot;
   }
  }
  return total;
 }
 for (let pass=0;pass<12;pass++) {
  let improved = false;
  for (const pool of pools.values()) {
   for (let i=0;i<pool.length;i++) for (let j=i+1;j<pool.length;j++) {
    const first = pool[i], second = pool[j];
    const teams = [...new Set([first.home,first.away,second.home,second.away])];
    const before = cost(teams);
    const slot = first.slot;
    first.slot = second.slot;
    second.slot = slot;
    if (cost(teams) < before) {
     first.startsAt = matchStart(settings,first.round,first.slot,matches);
     second.startsAt = matchStart(settings,second.round,second.slot,matches);
     improved = true;
    } else {
     second.slot = first.slot;
     first.slot = slot;
    }
   }
  }
  if (!improved) break;
 }
}
export function schedule(input:Match[],s:Settings):{matches:Match[];warnings:string[];penalty:number}{
 const matches=structuredClone(input),warnings:string[]=[];let penalty=0;
 const history=new Map<string,{slots:number[];pitches:Record<string,number>;last:number;wasLast:boolean}>();
 const get=(id:string)=>{if(!history.has(id))history.set(id,{slots:[],pitches:{},last:-1,wasLast:false});return history.get(id)!;};
 for(const round of [...new Set(matches.map(m=>m.round))].sort((a,b)=>a-b)){
 const slots=roundSlots(s,round,matches),ms=matches.filter(m=>m.round===round),occupied=new Set<string>();
 const podiumRound=ms.some(m=>m.thirdPlace);
 if(podiumRound)for(const m of ms){
  if(m.status==='finished'||m.locked)continue;
  m.pitch=s.pitches[0];
  m.slot=m.thirdPlace?0:1;
  m.startsAt=matchStart(s,round,m.slot,matches);
 }
 const fixed=(m:Match)=>podiumRound||m.locked||m.status==='finished';
 for(const m of ms.filter(fixed)){if(!s.pitches.includes(m.pitch)||m.slot<0||m.slot>=slots.length)throw Error('Un partido bloqueado no tiene cancha u horario válido.');const key=`${m.pitch}:${m.slot}`;if(occupied.has(key))throw Error('Conflicto entre partidos bloqueados.');occupied.add(key);}
 const pending=ms.filter(m=>!fixed(m)).sort((a,b)=>{const urgency=(m:Match)=>[m.home,m.away].filter(id=>get(id).wasLast).length;return urgency(b)-urgency(a)||hash(a.id+s.seed)-hash(b.id+s.seed);});
 // Reserve the first turn for one match from each zone when courts allow it.
 // Keep locked/finished matches intact; they may require an explicit warning.
 const zones=[...new Set(ms.filter(m=>m.group!==null).map(m=>m.group!))];
 const openings=new Set<Match>();
 if(zones.length<=s.pitches.length){for(const group of zones){if(ms.some(m=>m.group===group&&fixed(m)&&m.slot===0))continue;const first=pending.find(m=>m.group===group);if(first)openings.add(first);}}
 pending.sort((a,b)=>Number(openings.has(b))-Number(openings.has(a)));

 for(const m of pending){let best:{pitch:string;slot:number;cost:number}|null=null;
 const openNow=openings.has(m)&&s.pitches.some(p=>!occupied.has(`${p}:0`));
 for(let slot=0;slot<slots.length;slot++)for(let pi=0;pi<s.pitches.length;pi++){const pitch=s.pitches[pi];if(occupied.has(`${pitch}:${slot}`))continue;
 if(openNow&&slot!==0)continue;
 // A movable match must use the first free turn on its court, never leave a gap.
 if(Array.from({length:slot},(_,earlier)=>occupied.has(`${pitch}:${earlier}`)).some(used=>!used))continue;
 let cost=0;for(const id of [m.home,m.away]){const h=get(id);cost+=(h.slots[slot]||0)*12+(h.pitches[pitch]||0)*3;if(h.wasLast)cost+=slot>1?150:slot*3;if(h.last===slot)cost+=8;}
 if(s.mode==='rotation'&&m.group!==null&&pi!==(m.group+round-1)%s.pitches.length)cost+=100000;
 cost+=slot*0.1+(hash(m.id+pitch+slot+s.seed)%100)/10000;
 if(!best||cost<best.cost)best={pitch,slot,cost};}
 if(!best)throw Error(`Fecha ${round}: no hay capacidad. Revisá las canchas disponibles.`);
 m.pitch=best.pitch;m.slot=best.slot;m.startsAt=matchStart(s,round,m.slot,matches);occupied.add(`${m.pitch}:${m.slot}`);penalty+=best.cost;
 if(s.mode==='rotation'&&m.group!==null&&s.pitches.indexOf(m.pitch)!==(m.group+round-1)%s.pitches.length)warnings.push(`Fecha ${round}: se requiere una excepción de rotación de cancha.`);
 }
 if(zones.length<=s.pitches.length)for(const group of zones){if(!ms.some(m=>m.group===group&&m.slot===0))warnings.push(`Fecha ${round}: la zona ${String.fromCharCode(65+group)} no puede comenzar al inicio porque hay partidos bloqueados o finalizados.`);}
 for(const m of ms)for(const id of [m.home,m.away]){const h=get(id);h.slots[m.slot]=(h.slots[m.slot]||0)+1;h.pitches[m.pitch]=(h.pitches[m.pitch]||0)+1;h.last=m.slot;h.wasLast=m.slot===slots.length-1;}
 }
 rotateTeamSlots(matches,s);
 const errors=validateFixture(matches,s);if(errors.length)throw Error(errors.join(' '));return{matches,warnings,penalty:Math.round(penalty)};
}
export function validateFixture(matches:Match[],s:Settings){const errors:string[]=[];const seen=new Set<string>();for(const m of matches){if(m.home===m.away)errors.push('Un equipo no puede jugar contra sí mismo.');for(const id of [m.home,m.away]){const k=`${m.round}:${id}`;if(seen.has(k))errors.push(`Equipo programado dos veces en fecha ${m.round}.`);seen.add(k);}
 const slots=roundSlots(s,m.round,matches);if(!s.pitches.includes(m.pitch)||m.slot<0||m.slot>=slots.length){errors.push('Hay partidos sin cancha u horario asignado.');continue;}
 const expected=matchStart(s,m.round,m.slot,matches);
 if(!expected){if(m.startsAt||m.published||m.status==='finished')errors.push(`Completá el día y horario de inicio de la fecha ${m.round}.`);}
 else if(!m.startsAt||!Number.isFinite(Date.parse(m.startsAt))||Date.parse(m.startsAt)!==Date.parse(expected))errors.push('Partido fuera del calendario de su fecha.');}
 for(let i=0;i<matches.length;i++)for(let j=i+1;j<matches.length;j++){const a=matches[i],b=matches[j];if(!a.startsAt||!b.startsAt)continue;if(a.pitch===b.pitch||[a.home,a.away].some(t=>t===b.home||t===b.away)){const diff=Math.abs(Date.parse(a.startsAt)-Date.parse(b.startsAt))/60000;if(diff<s.duration+(s.autoSchedule?s.halftime||0:0)+s.buffer)errors.push('Superposición de partidos: revisá el tiempo de juego, entretiempo y pausa entre partidos.');}}
 return [...new Set(errors)];}
export {standings} from './standings';
export function rankings(t:Tournament){const rows=t.entrants.flatMap(e=>e.players.map(p=>({id:p.id,entrantId:e.id,name:p.name,team:e.name,goals:0,yellow:0,red:0})));for(const m of t.matches.filter(m=>m.status==='finished'&&m.published&&(m.kind!=='interzonal'||t.settings.interzonalStats)))for(const e of m.events.filter(e=>!e.voided)){const row=rows.find(p=>p.id===e.playerId&&p.entrantId===e.teamId);if(!row)continue;if(e.type==='goal')row.goals++;if(e.type==='yellow'||e.type==='second_yellow')row.yellow++;if(e.type==='red'||e.type==='second_yellow')row.red++;}return rows;}
export function equity(t:Tournament){return t.entrants.map(e=>{const ms=t.matches.filter(m=>m.home===e.id||m.away===e.id).sort((a,b)=>a.round-b.round);return{team:e.name,played:ms.length,first:ms.filter(m=>m.slot===0).length,second:ms.filter(m=>m.slot===1).length,last:ms.filter(m=>m.slot===roundSlots(t.settings,m.round,t.matches).length-1).length,repeatedLast:ms.filter((m,i)=>i>0&&m.slot===roundSlots(t.settings,m.round,t.matches).length-1&&ms[i-1].slot===roundSlots(t.settings,ms[i-1].round,t.matches).length-1).length,pitches:t.settings.pitches.map(p=>({name:p,count:ms.filter(m=>m.pitch===p).length}))};});}
