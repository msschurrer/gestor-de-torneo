import StaffSanctionPdfButton from './staff-sanction-pdf-button';
import {useState} from 'react';
import {sanctionKinds,sanctionPersonLabel,staffRoleLabel} from '../lib/sanctions';
import {uid,type Match,type Sanction,type Tournament} from '../lib/types';

export default function StaffSanctionEditor({t,savedTournament,match,busy,onSave}:{
 t:Tournament;savedTournament?:Tournament|null;match:Match;busy:boolean;onSave:(sanction:Sanction)=>Promise<void>;
}){
 const [memberId,setMemberId]=useState('');
 const [kind,setKind]=useState<Sanction['kind']>('games');
 const [reason,setReason]=useState('');
 const [start,setStart]=useState(String(match.round+1));
 const [games,setGames]=useState('1');
 const [amount,setAmount]=useState('0');
 const teams=t.entrants.filter(team=>team.id===match.home||team.id===match.away);
 const members=teams.flatMap(team=>(team.staff??[]).map(member=>({team,member})));
 const selected=members.find(({team,member})=>team.id+':'+member.id===memberId);
 const hasGames=kind==='games'||kind==='redeemable';
 const hasFine=kind==='fine'||kind==='redeemable';
 const validStart=Number.isInteger(Number(start))&&Number(start)>=1;
 const validGames=!hasGames||Number.isInteger(Number(games))&&Number(games)>=1&&Number(games)<=1000;
 const validAmount=!hasFine||amount!==''&&Number(amount)>=0&&Number(amount)<=1_000_000_000;
 const previous=(t.sanctions??[]).filter(s=>s.sourceMatchId===match.id&&!s.cancelled);
 return <details className="panel form-panel">
  <summary>Sanciones al cuerpo técnico</summary>
  {previous.map(s=><div key={s.id}><p className="muted"><b>{sanctionPersonLabel(t,s)}</b> · {sanctionKinds[s.kind]} · {s.reason}</p><StaffSanctionPdfButton t={savedTournament} id={s.id}/></div>)}
  {members.length===0?<p>Este partido todavía no tiene integrantes del cuerpo técnico. Podés cargarlos en Equipos y planteles.</p>:
  <form onSubmit={e=>{
   e.preventDefault();
   if(busy||!selected||!reason.trim()||!validStart||!validGames||!validAmount)return;
   void onSave({id:uid(),teamId:selected.team.id,staffId:selected.member.id,sourceMatchId:match.id,
    kind,reason:reason.trim(),startRound:Number(start),games:hasGames?Number(games):0,servedRounds:[],
    amount:hasFine?Number(amount):0,paid:false,cancelled:false});
  }}>
   <div className="form-grid">
    <label>Integrante<select required value={memberId} onChange={e=>setMemberId(e.target.value)}>
     <option value="">Elegí a quién sancionar</option>
     {members.map(({team,member})=><option key={team.id+':'+member.id} value={team.id+':'+member.id}>{member.name} · {staffRoleLabel(member)} · {team.name}</option>)}
    </select></label>
    <label>Tipo de sanción<select value={kind} onChange={e=>setKind(e.target.value as Sanction['kind'])}>
     {Object.entries(sanctionKinds).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>
    <label>Primera fecha de sanción<input required type="number" min={1} value={start} onChange={e=>setStart(e.target.value)}/></label>
    {hasGames&&<label>Fechas de suspensión<input required type="number" min={1} max={1000} value={games} onChange={e=>setGames(e.target.value)}/></label>}
    {hasFine&&<label>Importe de la multa ($)<input required type="number" min={0} max={1000000000} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>}
    <label className="span-2">Motivo de la sanción<textarea required rows={3} maxLength={1000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   </div>
   <button type="submit" className="button secondary" disabled={busy||!selected||!reason.trim()||!validStart||!validGames||!validAmount}>{busy?'Guardando…':'Guardar info y sanción'}</button>
  </form>}
 </details>;
}
