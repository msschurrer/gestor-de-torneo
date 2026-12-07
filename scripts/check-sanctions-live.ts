import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {uid,type Tournament,type Sanction} from '../lib/types';
import {sanctionState,sanctionEligibility} from '../lib/sanctions';
const c=JSON.parse(readFileSync('/workspace/scratch/torneo-13-checkpoint.json','utf8'));
const origin='https://gestor-torneos-kappa.vercel.app';
async function req(body:unknown){const r=await fetch(origin+'/api/manage',{method:'POST',headers:{'content-type':'application/json','x-tournament-key':c.key},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});const data=await r.json();assert.equal(r.status,200,JSON.stringify(data));return data as Tournament;}
let t=await req({action:'read',id:c.t.id});
const e=t.entrants[0];
t.sanctions=(['ban','games','fine','redeemable'] as const).map((kind,i)=>({id:uid(),teamId:e.id,playerId:e.players[i].id,kind,reason:'Prueba ficticia de resolución disciplinaria: '+kind,startRound:14,games:kind==='games'||kind==='redeemable'?3:0,servedRounds:[],amount:kind==='fine'||kind==='redeemable'?1000:0,paid:false,cancelled:false}));
t=await req({action:'save',tournament:t});assert.equal(t.sanctions?.length,4);const read=await req({action:'read',id:t.id});assert.deepEqual(read.sanctions,t.sanctions);assert(t.sanctions!.every(s=>!sanctionEligibility(t,s,14).eligible));
t.sanctions=t.sanctions!.map(s=>['fine','redeemable'].includes(s.kind)?{...s,paid:true,paidAfterRound:14}:s);t=await req({action:'save',tournament:t});const final=await req({action:'read',id:t.id});assert.deepEqual(final.sanctions,t.sanctions);for(const s of final.sanctions!){assert.equal(sanctionEligibility(final,s,14).eligible,false);assert.equal(sanctionEligibility(final,s,15).eligible,['fine','redeemable'].includes(s.kind));}
writeFileSync('/workspace/scratch/torneo-13-checkpoint.json',JSON.stringify({t:final,key:c.key}),{mode:0o600});console.log(JSON.stringify(final.sanctions!.map(s=>({kind:s.kind,round14:sanctionState(s,14),round15:sanctionState(s,15)})),null,2));
