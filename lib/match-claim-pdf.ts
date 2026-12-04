import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import {officialScore} from './match-claims';
import {roundLabel} from './playoffs';
import type {Match,Tournament} from './types';

export async function createMatchClaimPdf(t:Tournament,m:Match){
 const claim=m.claim;
 if(!claim||claim.decision==='pending'||!claim.resolution?.trim()){
  throw Error('Guardá la resolución del reclamo antes de descargarla.');
 }
 const pdf=await PDFDocument.create();
 const regular=await pdf.embedFont(StandardFonts.Helvetica);
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const supported=new Set(regular.getCharacterSet());
 const clean=(value:string)=>Array.from(value.normalize('NFC'),c=>supported.has(c.codePointAt(0)!)?c:'?').join('');
 const width=595.28,height=841.89,margin=42;
 const ink=rgb(.10,.20,.16),green=rgb(.12,.32,.23);
 let page=pdf.addPage([width,height]),y=height-margin;
 function text(value:string,size=11,font=regular,color=ink){
  for(const paragraph of value.split(/\r?\n/)){
   let line='';
   function draw(){
    if(y<margin+size){page=pdf.addPage([width,height]);y=height-margin;}
    if(line)page.drawText(line.trimEnd(),{x:margin,y:y-size,size,font,color});
    y-=size+5;
   }
   for(const c of clean(paragraph.replace(/\t/g,' '))){
    if(font.widthOfTextAtSize(line+c,size)>width-2*margin){
     const space=line.lastIndexOf(' ');
     const rest=space>0?line.slice(space+1):'';
     if(space>0)line=line.slice(0,space);
     draw();
     line=rest+c;
    }else line+=c;
   }
   draw();
  }
 }
 function section(label:string,value:string){
  y-=13;
  text(label,12,bold,green);
  text(value);
 }
 const home=t.entrants.find(team=>team.id===m.home);
 const away=t.entrants.find(team=>team.id===m.away);
 const claimant=claim.claimantId===m.home?home:away;
 const opponent=claim.claimantId===m.home?away:home;
 const player=opponent?.players.find(p=>p.id===claim.playerId);
 const score=officialScore(m);
 const played=`${m.homeScore??'—'} – ${m.awayScore??'—'}`;
 pdf.setTitle('Reclamo y resolución - '+clean(t.name));
 text('Reclamo y resolución',23,bold,green);
 text(t.name,14,bold);
 section('Partido',`${roundLabel(t,m.round)} · ${home?.name??'Local'} vs. ${away?.name??'Visitante'}`);
 section('Equipo reclamante',claimant?.name??'Equipo reclamante');
 if(player)section('Jugador observado',player.name);
 section('Motivo del reclamo',claim.reason);
 section(claim.decision==='accepted'?'Resolución · Reclamo aceptado':'Resolución · Reclamo rechazado',claim.resolution);
 section('Marcadores',`Jugado: ${played}\nOficial: ${score.homeScore??'—'} – ${score.awayScore??'—'}${score.awarded?' por resolución':''}`);
 return pdf.save();
}
