import {test} from 'node:test';
import assert from 'node:assert/strict';
import {demoTournament} from '../lib/demo';
import {applyMatchInfo} from '../lib/match-info';
import {officialScore} from '../lib/match-claims';
import {matchWinner} from '../lib/playoffs';
import {standings} from '../lib/standings';
import {tournamentSchema} from '../lib/validation';

test('an accepted away-team claim replaces the league result while preserving played goals and events',()=>{
 const t=demoTournament();
 const match={...t.matches[0],homeScore:5,awayScore:4,status:'finished' as const,published:true};
 t.matches=[match];
 t.settings.loss=1;
 const claim={claimantId:match.away,reason:'Inclusión indebida',decision:'pending' as const};
 const pending=applyMatchInfo(t,match.id,{...match,claim});
 assert.equal(officialScore(pending.matches[0]).homeScore,5);
 const accepted=applyMatchInfo(pending,match.id,{...match,claim:{...claim,decision:'accepted',resolution:'Reclamo verificado'}});
 const saved=tournamentSchema.parse(accepted);
 const result=saved.matches[0];
 assert.deepEqual(officialScore(result),{homeScore:0,awayScore:3,awarded:true});
 assert.equal(result.homeScore,5);
 assert.deepEqual(result.events,match.events);
 assert.equal(matchWinner(result),match.away);
 const rows=standings(saved);
 assert.equal(rows.find(row=>row.id===match.home)?.points,0);
 assert.equal(rows.find(row=>row.id===match.away)?.points,t.settings.win);
 assert.equal(rows.find(row=>row.id===match.away)?.gf,3);
 assert.equal(officialScore({...result,claim:{...result.claim!,decision:'rejected'}}).homeScore,5);
 assert.equal(tournamentSchema.safeParse({...saved,matches:[{...result,claim:{...result.claim!,resolution:''}}]}).success,false);
});

test('exports accepted and rejected resolutions, and blocks pending claims',async()=>{
 const t=demoTournament();
 const m={...t.matches[0],status:'finished' as const,homeScore:1,awayScore:0};
 const claim={claimantId:m.away,reason:'Participación indebida del delegado',resolution:'Se verificó el informe arbitral'};
 const {createMatchClaimPdf}=await import('../lib/match-claim-pdf');
 const {PDFDocument}=await import('pdf-lib');
 for(const decision of ['accepted','rejected'] as const){
  const pdf=await PDFDocument.load(await createMatchClaimPdf(t,{...m,claim:{...claim,decision}}));
  assert.match(pdf.getTitle()!,/Reclamo y resolución/);
  assert.equal(pdf.getPageCount(),1);
 }
 await assert.rejects(createMatchClaimPdf(t,{...m,claim:{...claim,decision:'pending'}}),/Guardá la resolución/);
});

test('long claim and resolution texts survive validation and PDF pagination',async()=>{
 const t=demoTournament(),m=t.matches[0];
 const reason='La comisión recibió el informe del partido. '.repeat(100).trim();
 const resolution='Se revisó la documentación y se confirmó el resultado oficial. '.repeat(100).trim();
 t.matches=[{...m,status:'finished',homeScore:5,awayScore:4,claim:{claimantId:m.away,reason,resolution,decision:'accepted'}}];
 const saved=tournamentSchema.parse(t);
 assert.equal(saved.matches[0].claim?.reason,reason);
 assert.equal(saved.matches[0].claim?.resolution,resolution);
 const {createMatchClaimPdf}=await import('../lib/match-claim-pdf');
 const {PDFDocument}=await import('pdf-lib');
 assert((await PDFDocument.load(await createMatchClaimPdf(saved,saved.matches[0]))).getPageCount()>1);
});
