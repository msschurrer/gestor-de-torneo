import assert from 'node:assert/strict';
import {test} from 'node:test';
import {PDFDocument} from 'pdf-lib';
import {demoTournament} from '../lib/demo';
import {createSanctionsPdf, sanctionsReport} from '../lib/sanctions-pdf';
import type {Sanction} from '../lib/types';

test('disciplinary PDFs distinguish matchday cards, continuing sanctions and tournament history', async () => {
 const t = demoTournament();
 const match = t.matches[0];
 const team = t.entrants.find(e => e.id === match.home)!;
 const player = team.players[0];
 const event = {id:'red',teamId:team.id,playerId:player.id,type:'red' as const,minute:10};
 t.matches = [
  {...match,round:1,events:[event,{...event,id:'voided',voided:true}]},
  {...match,id:'next',round:3,status:'scheduled',events:[]}
 ];
 const suspension: Sanction = {
  id:'sanction',teamId:team.id,playerId:player.id,sourceEventId:event.id,
  kind:'redeemable',reason:'Expulsión por roja directa',startRound:2,games:2,servedRounds:[],
  amount:100,paid:true,paidAfterRound:3,cancelled:false
 };
 t.sanctions = [suspension, {...suspension,id:'cancelled',cancelled:true}];
 assert.equal(sanctionsReport(t,1).cards[0].red,1);
 assert.equal(sanctionsReport(t,1).resolutions.length,1);
 assert.equal(sanctionsReport(t,3).cards.length,0);
 assert.equal(sanctionsReport(t,3).resolutions.length,1);
 assert.equal(sanctionsReport(t,4).resolutions.length,0);
 assert.equal(sanctionsReport(t).resolutions.length,1);
 assert.match((await PDFDocument.load(await createSanctionsPdf(t,3))).getTitle()!,/Fecha 3/);
 t.sanctions = Array.from({length:20},(_,i)=>({...suspension,id:String(i),reason:'Motivo extenso. '.repeat(65)}));
 const history = await PDFDocument.load(await createSanctionsPdf(t));
 assert.match(history.getTitle()!,/Torneo completo/);
 assert(history.getPageCount()>1);
});

test('an individual PDF is available for a saved staff sanction only',async()=>{
 const {createStaffSanctionPdf}=await import('../lib/sanctions-pdf');
 const t=demoTournament(),match=t.matches[0],team=t.entrants.find(e=>e.id===match.home)!;
 const member={id:crypto.randomUUID(),name:'Delegado de prueba',role:'delegado' as const};
 team.staff=[member];
 const sanction:Sanction={id:crypto.randomUUID(),teamId:team.id,staffId:member.id,sourceMatchId:match.id,
  kind:'redeemable',reason:'Resolución del torneo',startRound:2,games:1,servedRounds:[],amount:1500,paid:true,paidAfterRound:1,cancelled:false};
 t.sanctions=[sanction];
 const pdf=await PDFDocument.load(await createStaffSanctionPdf(t,sanction.id));
 assert.match(pdf.getTitle()!,/Sanción al cuerpo técnico/);
 assert.equal(pdf.getPageCount(),1);
 await assert.rejects(createStaffSanctionPdf({...t,sanctions:[{...sanction,cancelled:true}]},sanction.id),/sanción guardada/);
});

test('the PDF shows a payment clearance and preserves a separate unresolved dismissal',async()=>{
 const {disciplinaryPdfState}=await import('../lib/sanctions-pdf');
 const t=demoTournament(),team=t.entrants[0],player=team.players[0];
 t.matches=[];
 const payment:Sanction={id:crypto.randomUUID(),teamId:team.id,playerId:player.id,kind:'redeemable',
  reason:'Acumulación de amarillas',startRound:4,games:1,servedRounds:[],amount:100,paid:true,paidAfterRound:3,cancelled:false};
 t.sanctions=[payment];
 const state=(round:number,pending:boolean)=>disciplinaryPdfState(t,team.id,player.id,round,pending);
 assert.equal(state(4,false),'Habilitado por pago');
 assert.match(state(4,true),/^Habilitado por pago.*Expulsión sin resolución vinculada/);
 assert.equal(state(3,true),'Expulsión por resolver');
 t.sanctions.push({...payment,id:crypto.randomUUID(),kind:'ban',paid:false,paidAfterRound:undefined});
 assert.equal(state(4,true),'Expulsado del torneo');
});
