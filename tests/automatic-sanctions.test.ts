import {playerEligibility} from '../lib/sanctions';
import {test} from 'node:test';import assert from 'node:assert/strict';import {demoTournament} from '../lib/demo';import {uid} from '../lib/types';import {prepareTournamentSave} from '../lib/tournament-sync';import {applyMatchInfo} from '../lib/match-info';
test('goals and own goals update the main score; voiding corrects it without confirming the match',()=>{const t=demoTournament(),m=t.matches[0],team=t.entrants.find(e=>e.id===m.home)!;m.status='scheduled';m.events=[];const events=[{id:uid(),teamId:m.home,playerId:team.players[0].id,type:'goal' as const,minute:1},{id:uid(),teamId:m.home,playerId:team.players[0].id,type:'own_goal' as const,minute:2}];const next=applyMatchInfo(t,m.id,{events,note:''});assert.equal(next.matches[0].homeScore,1);assert.equal(next.matches[0].awayScore,1);assert.equal(next.matches[0].status,'scheduled');const corrected=applyMatchInfo(next,m.id,{events:events.map(e=>({...e,voided:true})),note:''});assert.equal(corrected.matches[0].homeScore,0);assert.equal(corrected.matches[0].awayScore,0);});
test('automatic accumulation is idempotent and corrections cancel the derived sanction',()=>{const t=demoTournament(),m=t.matches[0],team=t.entrants.find(e=>e.id===m.home)!;t.settings.autoYellowSanctions=true;t.settings.yellowLimit=2;t.settings.yellowBanGames=2;t.sanctions=[];t.matches=t.matches.map(x=>({...x,events:[],status:'scheduled'}));t.matches[0]={...m,round:1,status:'finished',published:true,events:Array.from({length:2},()=>({id:uid(),teamId:m.home,playerId:team.players[0].id,type:'yellow',minute:5}))};const next=prepareTournamentSave(t);assert.equal(next.sanctions!.length,1);assert.equal(next.sanctions![0].startRound,2);assert.equal(next.sanctions![0].games,2);assert.equal(prepareTournamentSave(next).sanctions!.length,1);next.matches[0].events=[];const corrected=prepareTournamentSave(next);assert(corrected.sanctions![0].cancelled);});

test('two yellows suspend the player for one match with the option to pay before it',()=>{
 const t=demoTournament(),m=t.matches[0],team=t.entrants.find(e=>e.id===m.home)!;
 const playerId=team.players[0].id;
 Object.assign(t.settings,{autoYellowSanctions:true,yellowLimit:2,yellowBanGames:1});
 t.sanctions=[];
 t.matches=[{...m,round:1,status:'finished',published:true,events:[1,2].map(minute=>({id:uid(),teamId:team.id,playerId,type:'yellow',minute}))}];
 const next=prepareTournamentSave(t),s=next.sanctions![0];
 assert.equal(s.kind,'redeemable');
 assert.equal(s.startRound,2);
 assert.equal(s.games,1);
 assert.equal(playerEligibility(next,team.id,playerId,2).eligible,false);
 assert.equal(playerEligibility({...next,sanctions:[{...s,paid:true,paidAfterRound:1}]},team.id,playerId,2).eligible,true);
 const legacy={...next,sanctions:[{...s,kind:'games' as const}]};
 assert.equal(prepareTournamentSave(legacy).sanctions![0].kind,'redeemable');
});
