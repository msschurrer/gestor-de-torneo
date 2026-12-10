import type {Tournament,Sanction,StaffMember} from './types';
export const sanctionKinds={ban:'Expulsión del torneo',games:'Suspensión por fechas',fine:'Inhabilitado hasta pagar multa',redeemable:'Suspensión con opción de pagar multa'};
export function sanctionState(s:Sanction,round:number){if(s.cancelled)return 'Anulada';if(round<s.startRound)return 'Pendiente de inicio';if(s.kind==='ban')return 'Expulsado del torneo';const paid=s.paid&&s.paidAfterRound!==undefined&&round>s.paidAfterRound;if(s.kind==='fine')return paid?'Habilitado por pago':'Inhabilitado por multa pendiente';if(s.reinstatedRound!==undefined&&round>=s.reinstatedRound)return 'Habilitado por resolución';const served=s.servedRounds.filter(r=>r<round).length;if(served>=s.games)return 'Cumplida';if(s.kind==='redeemable'&&paid)return 'Habilitado por pago';return `Suspendido · ${s.games-served} fecha(s) pendientes`;}
const staffRoles:Record<StaffMember['role'],string>={dt:'DT',ayudante:'Ayudante',delegado:'Delegado',otro:'Cuerpo técnico'};
export function staffRoleLabel(member:StaffMember){
 return member.role==='otro'&&member.detail ? member.detail : staffRoles[member.role];
}
export function sanctionPersonLabel(t:Tournament,s:Sanction){
 const team=t.entrants.find(e=>e.id===s.teamId);
 if(s.staffId){
  const member=team?.staff?.find(p=>p.id===s.staffId);
  return member ? member.name+' · '+staffRoleLabel(member) : 'Integrante del cuerpo técnico';
 }
 return team?.players.find(p=>p.id===s.playerId)?.name??'Jugador';
}
function eligibility(t:Tournament,selected:Sanction[],round:number){
 const reasons=selected.map(s=>sanctionState(withCompletedRounds(t,s),round))
  .filter(state=>state==='Expulsado del torneo'||state.startsWith('Inhabilitado')||state.startsWith('Suspendido'));
 return {eligible:reasons.length===0,reasons};
}
export function unresolvedDismissalRounds(t:Tournament,teamId:string,playerId:string,round:number){
 const resolved=new Set((t.sanctions??[]).filter(s=>!s.cancelled&&s.teamId===teamId&&s.playerId===playerId).map(s=>s.sourceEventId));
 return [...new Set(t.matches.filter(m=>m.status==='finished'&&m.published&&m.round<round&&m.events.some(e=>
  !e.voided&&e.teamId===teamId&&e.playerId===playerId&&(e.type==='red'||e.type==='second_yellow')&&!resolved.has(e.id)
 )).map(m=>m.round))].sort((a,b)=>a-b);
}
export function playerEligibility(t:Tournament,teamId:string,playerId:string,round:number){
 const {reasons}=eligibility(t,(t.sanctions??[]).filter(s=>s.teamId===teamId&&s.playerId===playerId),round);
 for(const origin of unresolvedDismissalRounds(t,teamId,playerId,round)){
  reasons.push('Inhabilitado por expulsión (fecha '+origin+') · Pendiente de resolución');
 }
 return {eligible:reasons.length===0,reasons};
}
export function playerDisciplinaryStatus(t:Tournament,teamId:string,playerId:string,round:number){
 const eligibility=playerEligibility(t,teamId,playerId,round);
 if(!eligibility.eligible)return eligibility.reasons.join(' · ');
 const paid=(t.sanctions??[]).some(s=>s.teamId===teamId&&s.playerId===playerId&&!s.cancelled&&
  (s.kind==='fine'||s.kind==='redeemable')&&s.paid&&s.paidAfterRound!==undefined&&
  round>=s.startRound&&round>s.paidAfterRound);
 return paid?'Habilitado por pago':'Habilitado';
}
export function sanctionEligibility(t:Tournament,s:Sanction,round:number){
 return eligibility(t,(t.sanctions??[]).filter(other=>other.teamId===s.teamId&&
  (s.staffId ? other.staffId===s.staffId : other.playerId===s.playerId)),round);
}

export function returnToPlay(s:Sanction) {
 if (s.cancelled) return 'Sanción anulada';
 if (s.kind==='ban') return 'Sin regreso · expulsión del torneo';
 const possible: number[] = [];
 if ((s.kind==='fine'||s.kind==='redeemable')&&s.paid&&s.paidAfterRound!==undefined) {
  possible.push(Math.max(s.startRound,s.paidAfterRound+1));
 }
 if (s.kind==='fine'&&!possible.length) return 'Regreso pendiente de pago';
 if (s.reinstatedRound!==undefined) possible.push(s.reinstatedRound);
 if (s.kind!=='fine'&&s.games>0&&s.servedRounds.length>=s.games) {
  possible.push([...s.servedRounds].sort((a,b)=>a-b)[s.games-1]+1);
 }
 if (possible.length) return `Puede volver desde la fecha ${Math.min(...possible)}`;
 return `Regreso pendiente · faltan ${Math.max(0,s.games-s.servedRounds.length)} fecha(s)`;
}

export const SECOND_YELLOW_SUSPENSION = 2;

export function correctSecondYellowSuspension(t:Tournament,s:Sanction):Sanction {
 if(s.cancelled || !s.sourceEventId || (s.kind!=='games' && s.kind!=='redeemable') || s.games>=SECOND_YELLOW_SUSPENSION)return s;
 const linked=t.matches.some(m=>m.events.some(e=>e.id===s.sourceEventId&&e.teamId===s.teamId&&e.playerId===s.playerId&&e.type==='second_yellow'&&!e.voided));
 return linked ? {...s,games:SECOND_YELLOW_SUSPENSION} : s;
}

/** Count completed matches of the player's team, including existing manual confirmations. */
export function withCompletedRounds(tournament: Tournament, sanction: Sanction): Sanction {
 sanction=correctSecondYellowSuspension(tournament,sanction);
 if (sanction.kind !== 'games' && sanction.kind !== 'redeemable') return sanction;
 const completed = new Set(sanction.servedRounds);
 for (const match of tournament.matches) {
  if (match.status !== 'finished' || !match.published || match.round < sanction.startRound) continue;
  if (match.home !== sanction.teamId && match.away !== sanction.teamId) continue;
  if (match.events.some(event=>!event.voided && event.teamId===sanction.teamId && event.playerId===sanction.playerId)) continue;
  completed.add(match.round);
 }
 return {...sanction,servedRounds:[...completed].sort((a,b)=>a-b).slice(0,sanction.games)};
}

export function disciplinaryTable(tournament: Tournament, includePendingMatches = false) {
 const cards = new Map<string,{yellow:number;red:number;secondYellow:number;expulsions:{id:string;round:number;type:'red'|'second_yellow'}[]}>();
 const sanctions = new Map<string,Sanction[]>();
 for (const sanction of tournament.sanctions ?? []) {
  if (sanction.cancelled || sanction.staffId) continue;
  const key = sanction.teamId+':'+sanction.playerId;
  const rows = sanctions.get(key) ?? [];
  rows.push(sanction);
  sanctions.set(key,rows);
 }
 for (const match of tournament.matches) {
  if (!includePendingMatches && (!match.published || match.status !== 'finished')) continue;
  for (const event of match.events) {
   if (event.voided || event.type==='goal' || event.type==='own_goal') continue;
   const key = event.teamId+':'+event.playerId;
   const row = cards.get(key) ?? {yellow:0,red:0,secondYellow:0,expulsions:[]};
   if (event.type==='yellow') row.yellow++;
   if (event.type==='red') row.red++;
   if (event.type==='second_yellow') { row.yellow++; row.secondYellow++; }
   if (event.type !== 'yellow') row.expulsions.push({id:event.id,round:match.round,type:event.type});
   cards.set(key,row);
  }
 }
 return tournament.entrants.flatMap(team=>team.players.flatMap(player=>{
  const key = team.id+':'+player.id;
  const playerCards = cards.get(key);
  const resolutions = sanctions.get(key) ?? [];
  if (!playerCards && !resolutions.length) return [];
  return [{teamId:team.id,team:team.name,playerId:player.id,player:player.name,
   yellow:playerCards?.yellow ?? 0,red:playerCards?.red ?? 0,secondYellow:playerCards?.secondYellow ?? 0,
   pending:playerCards?.expulsions.filter(event=>!resolutions.some(s=>!s.cancelled&&s.sourceEventId===event.id)) ?? []}];
 })).sort((a,b)=>(b.red+b.secondYellow)-(a.red+a.secondYellow)||b.yellow-a.yellow||a.player.localeCompare(b.player,'es'));
}
