import {battleOutcome} from './battle-result.js';
import {battleRoundKey} from './series-match.js';

// Only the authoritative, completed match can advance its room's rematch series.
export function settleLiveBattle(room,matchKey,snapshot,settleMatch){
 if(!room||!snapshot?.finished||room.matchSettled||room.phase!=='finished')return false;
 const expected=battleRoundKey(room);
 if(matchKey!==room.code+':'+expected||room.battleSync?.key!==expected||!room.battleSync?.result?.live)return false;
 const winner=battleOutcome(snapshot.teams).winner;
 room.battleSync.result={...room.battleSync.result,winner,rounds:snapshot.round,teams:structuredClone(snapshot.teams),log:structuredClone(snapshot.events),summary:structuredClone(snapshot.summary),finished:true};
 // In a series, settleMatch returns false until the series is decided.
 if(settleMatch(room,winner)!==false)room.battleSettlementPending=false;
 return true;
}
