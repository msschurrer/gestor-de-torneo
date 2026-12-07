'use client';
import {useState} from 'react';
import {Download} from 'lucide-react';
import {downloadPdf} from '../lib/download-pdf';
import type {Tournament} from '../lib/types';

export default function StaffSanctionPdfButton({t,id}:{t?:Tournament|null;id:string}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 if(!t?.sanctions?.some(s=>s.id===id&&s.staffId&&!s.cancelled))return null;
 async function download(saved:Tournament){
  setBusy(true);
  setError('');
  try{
   const {createStaffSanctionPdf}=await import('../lib/sanctions-pdf');
   downloadPdf(await createStaffSanctionPdf(saved,id),`sancion-cuerpo-tecnico-${saved.slug}-${id.slice(0,8)}.pdf`);
  }catch(err){setError(err instanceof Error?err.message:'No pudimos generar el PDF.');}
  finally{setBusy(false);}
 }
 return <div className="print-button">
  <button type="button" className="button secondary" disabled={busy} onClick={()=>void download(t)}>
   <Download size={16}/>{busy?'Generando PDF…':'Descargar sanción en PDF'}
  </button>
  {error&&<p role="alert" className="error">{error}</p>}
 </div>;
}
