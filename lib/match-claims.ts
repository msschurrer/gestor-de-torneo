import type {Match} from './types';

export type MatchClaim = {
 claimantId:string;
 playerId?:string;
 reason:string;
 decision:'pending'|'accepted'|'rejected';
 resolution?:string;
};

export function officialScore(match:Match) {
 const awarded = match.status==='finished' && match.claim?.decision==='accepted';
 return {
  homeScore:awarded ? (match.claim!.claimantId===match.home ? 3 : 0) : match.homeScore,
  awayScore:awarded ? (match.claim!.claimantId===match.away ? 3 : 0) : match.awayScore,
  awarded
 };
}
