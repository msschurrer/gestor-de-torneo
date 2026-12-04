import {useState} from 'react';
import {Download} from 'lucide-react';
import {downloadPdf} from '../lib/download-pdf';
import type {Match,Tournament} from '../lib/types';
import type {MatchClaim} from '../lib/match-claims';

export default function MatchClaimEditor({t,match,savedMatch,onChange}:{t:Tournament;match:Match;savedMatch?:Match;onChange:(claim:MatchClaim)=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const claim=match.claim;
 const savedClaim=savedMatch?.claim;
 const closed=!!savedClaim?.resolution?.trim()&&savedClaim.decision!=='pending';
 const unchanged=JSON.stringify(claim)===JSON.stringify(savedClaim);
 async function download(){
  if(!savedMatch||!closed||!unchanged)return;
  setBusy(true);
  setError('');
  try{
   const {createMatchClaimPdf}=await import('../lib/match-claim-pdf');
   downloadPdf(await createMatchClaimPdf(t,savedMatch),`reclamo-${t.slug}-fecha-${savedMatch.round}-${savedMatch.id.slice(0,8)}.pdf`);
  }catch(err){setError(err instanceof Error?err.message:'No pudimos generar el PDF.');}
  finally{setBusy(false);}
 }
 const teams=t.entrants.filter(team=>[match.home,match.away].includes(team.id));
 const opponent=teams.find(team=>team.id!==claim?.claimantId);
 return <details className="panel form-panel">
  <summary>Reclamos {claim && '· '+({pending:'Pendiente',accepted:'Aceptado',rejected:'Rechazado'}[claim.decision])}</summary>
  {!claim?<button type="button" className="button secondary" onClick={()=>onChange({claimantId:match.home,reason:'',decision:'pending'})}>Registrar reclamo</button>:<>
   <p className="info-line">Si aceptás el reclamo y guardás, el equipo reclamante gana 3–0 por resolución. El marcador jugado queda registrado.</p>
   <div className="form-grid">
    <label>Equipo reclamante<select value={claim.claimantId} onChange={event=>onChange({...claim,claimantId:event.target.value,playerId:undefined})}>{teams.map(team=><option key={team.id} value={team.id}>{team.name}</option>)}</select></label>
    <label>Jugador observado<select value={claim.playerId??''} onChange={event=>onChange({...claim,playerId:event.target.value||undefined})}><option value="">Sin identificar</option>{opponent?.players.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}</select></label>
    <label className="span-2">Motivo del reclamo<textarea maxLength={300} rows={2} value={claim.reason} onChange={event=>onChange({...claim,reason:event.target.value})}/></label>
    <label>Decisión<select value={claim.decision} onChange={event=>onChange({...claim,decision:event.target.value as MatchClaim['decision']})}><option value="pending">Pendiente</option><option value="accepted">Aceptar · resultado 3–0</option><option value="rejected">Rechazar</option></select></label>
    {claim.decision!=='pending'&&<label>Fundamento de la resolución<textarea maxLength={300} rows={2} value={claim.resolution??''} onChange={event=>onChange({...claim,resolution:event.target.value})}/></label>}
   </div>
   {closed&&unchanged&&<button type="button" className="button secondary" disabled={busy} onClick={download}><Download size={16}/>{busy?'Generando PDF…':'Descargar reclamo y resolución en PDF'}</button>}
   {claim.decision!=='pending'&&(!closed||!unchanged)&&<p className="muted">Guardá la información del partido para habilitar la descarga del PDF.</p>}
   {error&&<p role="alert" className="error">{error}</p>}
   {t.visibility!=='private'&&<p className="muted">Los datos del reclamo se guardan con el partido público. Usá solo información deportiva.</p>}
  </>}
 </details>;
}
