'use client';
import {useRef,useState} from 'react';
import {Plus,ChevronRight,CheckCircle2} from 'lucide-react';
import {uid,type Tournament,type Sanction} from '../lib/types';
import {filterDisciplineByTeams,SECOND_YELLOW_SUSPENSION,sanctionKinds,sanctionState,sanctionEligibility,manualPlayerEligibility,sanctionPersonLabel,returnToPlay,withCompletedRounds} from '../lib/sanctions';
import StaffSanctionPdfButton from './staff-sanction-pdf-button';
import FixturePdfButton from './fixture-pdf-button';
import DisciplinaryTable from './disciplinary-table';
type SanctionPatch=Partial<Pick<Sanction,'reason'|'amount'|'paid'|'paidAfterRound'|'reinstatedRound'|'cancelled'>>;
export default function SanctionsPanel({t,savedTournament,onChange,onSave,onToggle,busy=false}:{t:Tournament;savedTournament?:Tournament|null;onChange?:(sanctions:Sanction[])=>void;onSave?:()=>void;onToggle?:(teamId:string,playerId:string,round:number,eligible:boolean)=>void;busy?:boolean}){
 const [team,setTeam]=useState(t.entrants[0]?.id||''),[player,setPlayer]=useState(''),[kind,setKind]=useState<Sanction['kind']>('games'),[games,setGames]=useState(1),[start,setStart]=useState(1),[reason,setReason]=useState(''),[amount,setAmount]=useState(0),[round,setRound]=useState(Math.max(1,...t.matches.filter(m=>m.status==='finished').map(m=>m.round+1))),[error,setError]=useState(''),[adding,setAdding]=useState(false),[filter,setFilter]=useState('all'),[sourceEventId,setSourceEventId]=useState<string>();
 const [teamSelection,setTeamSelection]=useState<Set<string>|null>(null);
 const filtered=filterDisciplineByTeams(t,teamSelection);
 const selectedCount=filtered.entrants.length;
 const allSelected=selectedCount===t.entrants.length;
 function toggleTeam(id:string,checked:boolean){
  setTeamSelection(previous=>{
   const selection=new Set(previous??t.entrants.map(team=>team.id));
   if(checked)selection.add(id);
   else selection.delete(id);
   return t.entrants.every(team=>selection.has(team.id))?null:selection;
  });
 }
 const resolutionForm=useRef<HTMLFormElement>(null);
 const all=t.sanctions||[],patch=(id:string,p:SanctionPatch)=>onChange?.(all.map(s=>s.id===id?{...s,...p}:s));
 const visible=(filtered.sanctions??[]).filter(s=>{
  if(s.cancelled)return false;
  if(filter==='all')return true;
  const {eligible}=sanctionEligibility({...t,sanctions:[s]},s,round);
  return filter==='resolved'?eligible:!eligible;
 });
 return <section className="sanctions-workspace"><div className="section-heading"><div><h2>Sanciones</h2><p className="muted">Resoluciones, cumplimiento y habilitaciones.</p></div>{onChange&&<button className="button" onClick={()=>{setSourceEventId(undefined);setGames(1);setReason('');setStart(round);setAdding(!adding);}}><Plus size={16}/>{adding?'Cerrar carga':'Nueva sanción'}</button>}</div><div className="sanctions-toolbar"><label>Consultar habilitación para la fecha<input type="number" min={1} value={round} onChange={e=>setRound(Math.max(1,+e.target.value))}/></label><label>Ver resoluciones<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Todas</option><option value="active">Vigentes</option><option value="resolved">Habilitados</option></select></label>{onChange&&<div className="inline wrap"><FixturePdfButton t={filtered} report="sanciones" round={round}/><FixturePdfButton t={filtered} report="sanciones"/></div>}</div>
 {t.entrants.length>0&&<details className="panel sanction-team-filter">
  <summary>Equipos · {allSelected?'Todos los equipos':selectedCount===0?'Ninguno seleccionado':selectedCount===1?'1 seleccionado':selectedCount+' seleccionados'}</summary>
  <div className="inline wrap">
   <button type="button" className="button secondary small-button" onClick={()=>setTeamSelection(null)} disabled={allSelected}>Seleccionar todos</button>
   <button type="button" className="button secondary small-button" onClick={()=>setTeamSelection(new Set())} disabled={selectedCount===0}>Limpiar selección</button>
  </div>
  <div className="sanction-team-options" role="group" aria-label="Equipos para consultar sanciones">
   {[...t.entrants].sort((a,b)=>a.name.localeCompare(b.name,'es')).map(team=><label key={team.id} className="checkbox">
    <input type="checkbox" checked={teamSelection===null||teamSelection.has(team.id)} onChange={event=>toggleTeam(team.id,event.target.checked)}/>
    {team.name}
   </label>)}
  </div>
 </details>}
 {onSave&&<button type="button" className="button" disabled={busy} onClick={onSave}><CheckCircle2 size={16}/>{busy?'Guardando…':'Guardar sanciones en línea'}</button>}
 {selectedCount>0&&<DisciplinaryTable t={filtered} round={round} onToggle={onToggle} busy={busy} onResolve={onChange?(teamId,playerId,event)=>{
  setTeam(teamId);setPlayer(playerId);setStart(event?event.round+1:round);setKind(event||t.settings.yellowLimit===2?'redeemable':'games');setGames(event?.type==='second_yellow'?SECOND_YELLOW_SUSPENSION:1);setAmount(0);
  setSourceEventId(event?.id);setReason(!event?'Acumulación de amarillas':event.type==='red'?'Expulsión por roja directa':'Expulsión por doble amarilla');setError('');setAdding(true);requestAnimationFrame(()=>resolutionForm.current?.scrollIntoView({block:'nearest'}));
 }:undefined}/>} 
 {onChange&&adding&&<form ref={resolutionForm} className="panel form-panel sanction-new" onSubmit={e=>{e.preventDefault();if(!player||!reason.trim()){setError('Elegí jugador y completá el motivo.');return;}if(sourceEventId&&all.some(s=>!s.cancelled&&s.sourceEventId===sourceEventId)){setError('Esa expulsión ya tiene una resolución.');return;}onChange([...all,{id:uid(),sourceEventId,teamId:team,playerId:player,kind,reason:reason.trim(),startRound:start,games:['games','redeemable'].includes(kind)?games:0,servedRounds:[],amount:['fine','redeemable'].includes(kind)?amount:0,paid:false,cancelled:false}]);setReason('');setError('');setAdding(false);}}><h3>Registrar resolución</h3><div className="form-grid"><label>Equipo<select disabled={!!sourceEventId} value={team} onChange={e=>{setTeam(e.target.value);setPlayer('');}}>{t.entrants.map(e=><option key={e.id} value={e.id}>{e.name}</option>)}</select></label><label>Jugador<select required disabled={!!sourceEventId} value={player} onChange={e=>setPlayer(e.target.value)}><option value="">Elegir jugador</option>{t.entrants.find(e=>e.id===team)?.players.map(p=><option key={p.id} value={p.id}>{p.number} · {p.name}</option>)}</select></label><label>Tipo de sanción<select value={kind} onChange={e=>setKind(e.target.value as Sanction['kind'])}>{Object.entries(sanctionKinds).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Primera fecha inhabilitado<input required type="number" min={1} value={start} onChange={e=>setStart(+e.target.value)}/></label>{['games','redeemable'].includes(kind)&&<label>Fechas de suspensión<input required type="number" min={1} max={1000} value={games} onChange={e=>setGames(+e.target.value)}/></label>}{['fine','redeemable'].includes(kind)&&<label>Multa ($)<input required type="number" min={0} value={amount} onChange={e=>setAmount(+e.target.value)}/></label>}<label className="span-2">Motivo<textarea required maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)} rows={2}/></label></div><div className="inline wrap"><button className="button" type="submit">Registrar sanción</button><button className="button secondary" type="button" onClick={()=>setAdding(false)}>Cancelar</button></div>{error&&<p role="alert">{error}</p>}</form>}
 {!visible.length&&<div className="panel sanctions-empty"><CheckCircle2 size={25}/><h3>{selectedCount===0&&t.entrants.length>0?'Seleccioná uno o más equipos':'No hay resoluciones para este filtro'}</h3></div>}
 <div className="sanction-list">{visible.map(s=><SanctionCard key={s.id} t={t} savedTournament={savedTournament} s={s} round={round} onPatch={onChange?(p)=>patch(s.id,p):undefined}/>)}</div><p className="info-line">Los partidos finalizados del equipo cuentan para cumplir la suspensión. Las fechas libres no cuentan. El organizador confirma el pago. El pago habilita desde la fecha siguiente a la indicada, siempre que no haya otra sanción vigente. {onChange&&'Para ver las resoluciones y los pagos en otros dispositivos, elegí Guardar sanciones en línea.'}</p></section>;
}
function SanctionCard({t,savedTournament,s,round,onPatch}:{t:Tournament;savedTournament?:Tournament|null;s:Sanction;round:number;onPatch?:(p:SanctionPatch)=>void}){
 const [reentry,setReentry]=useState(s.reinstatedRound??Math.max(round,s.startRound+1));const e=t.entrants.find(e=>e.id===s.teamId),eligible=(s.playerId?manualPlayerEligibility(t,s.teamId,s.playerId,round):undefined)??sanctionEligibility(t,s,round).eligible;
 const sourceMatch=t.matches.find(m=>m.id===s.sourceMatchId);
 const effective=withCompletedRounds(t,s);
 const served=effective.servedRounds.filter(date=>date<round).length;
 const [paymentRound,setPaymentRound]=useState(s.paidAfterRound??Math.max(0,round-1));
 return <details className="panel sanction-card"><summary><span className={`sanction-dot ${eligible?'eligible':''}`}/><span className="sanction-person"><strong>{sanctionPersonLabel(t,s)}<small>{e?.name}</small></strong><span>{returnToPlay(effective)}</span></span><span className={`sanction-badge ${eligible?'eligible':''}`}>{s.cancelled?'Anulada':eligible?'Habilitado':'No habilitado'}</span><ChevronRight size={17}/></summary><div className="sanction-card-body"><div className="sanction-resolution"><b>{sanctionKinds[s.kind]}</b><span>Desde fecha {s.startRound} · {sanctionState(effective,round)}</span><p>{s.reason}</p>{sourceMatch&&<small>Partido de origen · Fecha {sourceMatch.round}</small>}</div>{['fine','redeemable'].includes(s.kind)&&<div className="sanction-payment"><b>Multa: ${s.amount}</b><p>{s.paid?`Pago recibido después de fecha ${s.paidAfterRound}`:'Pago pendiente'}</p></div>}
 {s.staffId&&<StaffSanctionPdfButton t={savedTournament} id={s.id}/>}
 {onPatch&&!s.cancelled&&<>{(s.kind==='fine'||s.kind==='redeemable')&&!s.paid&&<label>Importe de la multa ($)<input type="number" min={0} value={s.amount} onChange={ev=>onPatch({amount:Math.max(0,+ev.target.value)})}/></label>}<label>Motivo de la resolución<input maxLength={1000} value={s.reason} onChange={ev=>onPatch({reason:ev.target.value})}/></label>{['games','redeemable'].includes(s.kind)&&<><p>Cumplimiento para la fecha consultada: {served}/{effective.games} fechas.</p><div className="resolution-return"><label>Fecha de regreso por resolución<input type="number" min={s.startRound+1} value={reentry} onChange={ev=>setReentry(+ev.target.value)}/></label><button type="button" className="button secondary" disabled={!Number.isInteger(reentry)||reentry<=s.startRound} onClick={()=>{if(confirm(`¿Resolver la habilitación desde la fecha ${reentry}? Esta resolución sustituye las fechas pendientes de esta sanción.`))onPatch({reinstatedRound:reentry});}}>Resolver regreso</button>{s.reinstatedRound!==undefined&&<button type="button" className="text-link" onClick={()=>{if(confirm('¿Revertir la resolución de regreso? Volverá a exigirse el cumplimiento o pago permitido.'))onPatch({reinstatedRound:undefined});}}>Revertir resolución</button>}</div></>}
 {['fine','redeemable'].includes(s.kind)&&<div className="resolution-return"><label>Pago recibido después de la fecha<input type="number" min={0} step={1} value={paymentRound} disabled={s.paid} onChange={ev=>setPaymentRound(ev.target.valueAsNumber)}/></label><button type="button" className="button" disabled={!s.paid&&(!Number.isInteger(paymentRound)||paymentRound<0)} onClick={()=>{if(confirm(s.paid?'¿Revertir la confirmación de pago?':'¿Confirmar pago recibido y habilitar desde la fecha siguiente, si no existen otras sanciones?'))onPatch({paid:!s.paid,paidAfterRound:s.paid?undefined:paymentRound});}}>{s.paid?'Revertir pago':'Confirmar pago y habilitar'}</button></div>}
 <button type="button" className="text-link" onClick={()=>{if(confirm('¿Anular esta sanción? El historial se conserva.'))onPatch({cancelled:true});}}>Anular sanción</button></>}
 </div></details>;
}
