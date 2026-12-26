// Server-owned best-of-N series inside one paid match. One auction, then up to
// N battles; between battles each seat replaces or strengthens one hero.
// Settlement (gold, rating, chests, bot receipts) still runs once per match.
import {randomInt as secureRandomInt} from 'node:crypto';
import {
 normalizeSeriesLength,seriesOutcome,seriesWinsNeeded,seriesOffers,chooseBotSeriesChoice,defaultSeriesChoice,
 validateSeriesChoice,clampStars,SERIES_CHOICE_MS,SERIES_REVIEW_MS,SERIES_OFFERS,SERIES_LOSER_OFFERS,SERIES_MAX_STARS,bondProgress
} from './public/series-rules.js';
import {preferredLane} from './public/preparation-formation.js';

export const seriesMatchKey=room=>String(room.matchNumber||1)+':'+String(room.created);
// Battle 1 keeps the historical key so one-battle matches are unchanged.
export function battleRoundKey(room){
 const base=seriesMatchKey(room),round=room?.seriesState?.round||1;
 return round>1?base+':r'+round:base;
}
export const stripBattleRound=key=>String(key||'').replace(/:r\d{1,2}$/,'');
export const isBattleRoundKey=(room,key)=>key===battleRoundKey(room);

export function roomSeriesLength(room){
 // Campaign stages keep their single-battle star rules.
 if(room?.commanderCampaign)return 1;
 return normalizeSeriesLength(room?.seriesLength,1);
}

export function ensureSeriesState(room){
 const length=roomSeriesLength(room),match=seriesMatchKey(room);
 if(room.seriesState?.match!==match)room.seriesState={match,length,needed:seriesWinsNeeded(length),round:1,wins:[0,0],battles:0,phase:'battle',history:[],choices:[null,null],offers:[[],[]],deadline:null,carry:null};
 return room.seriesState;
}

// Called once per finished battle. Returns {decided, winner}.
export function recordSeriesBattle(room,battleWinner,{now=Date.now(),pool=[],powerOf=()=>0,randomInt=secureRandomInt}={}){
 const state=ensureSeriesState(room);
 const key=battleRoundKey(room);
 if(state.history.some(entry=>entry.key===key)){
  const outcome=seriesOutcome({length:state.length,wins:state.wins,battles:state.battles});
  return {decided:outcome!==undefined,winner:outcome??null,replayed:true};
 }
 const winner=battleWinner===0||battleWinner===1?battleWinner:null;
 state.battles++;
 if(winner!==null)state.wins[winner]++;
 state.history.push({key,round:state.round,winner,choices:null});
 const outcome=seriesOutcome({length:state.length,wins:state.wins,battles:state.battles});
 if(outcome!==undefined){state.phase='done';state.deadline=null;state.winner=outcome;return {decided:true,winner:outcome};}
 const teams=room.players.map(player=>player.team);
 const counts=[0,1].map(seat=>winner===null||winner===seat?SERIES_OFFERS:SERIES_LOSER_OFFERS);
 state.offers=seriesOffers({pool,teams,counts,randomInt});
 state.choices=[null,null];
 state.phase='choice';
 state.choiceStartsAt=now+SERIES_REVIEW_MS;
 state.deadline=state.choiceStartsAt+SERIES_CHOICE_MS;
 if(room.mode==='bot'){
  const bot=room.players[1];
  const choice=chooseBotSeriesChoice({team:bot.team,offers:state.offers[1],difficulty:room.difficulty||'medium',powerOf});
  state.choices[1]=choice&&validateSeriesChoice(choice,bot.team,state.offers[1])?choice:{type:'skip'};
 }
 return {decided:false,winner:null};
}

export function submitSeriesChoice(room,seat,choice){
 const state=room.seriesState;
 if(!state||state.phase!=='choice')throw Object.assign(Error('Şu an tur arası seçimi yok.'),{status:409});
 if(state.choices[seat])throw Object.assign(Error('Bu tur için seçimini zaten yaptın.'),{status:409});
 const clean=choice?.type==='replace'?{type:'replace',offerId:String(choice.offerId||''),outId:String(choice.outId||'')}:choice?.type==='strengthen'?{type:'strengthen',heroId:String(choice.heroId||'')}:null;
 if(!validateSeriesChoice(clean,room.players[seat].team,state.offers[seat]))throw Object.assign(Error('Geçersiz tur arası seçimi.'),{status:400});
 state.choices[seat]=clean;
 return clean;
}

export const seriesChoicesDue=(room,now=Date.now())=>room?.seriesState?.phase==='choice'&&(room.seriesState.choices.every(Boolean)||now>=room.seriesState.deadline);

// Apply both choices and open the next battle. `cardFor(id)` returns a fresh
// auction card ({id,name,universe,power,...}) for a replacement hero.
export function applySeriesChoices(room,{cardFor,previousFormations=[null,null]}){
 const state=room.seriesState;
 if(!state||state.phase!=='choice')return false;
 const applied=[null,null],carry=[null,null];
 for(let seat=0;seat<2;seat++){
  const player=room.players[seat];
  let choice=state.choices[seat];
  if(!choice||choice.type==='skip'||!validateSeriesChoice(choice,player.team,state.offers[seat]))choice=choice?.type==='skip'?null:defaultSeriesChoice(player.team);
  const formation=previousFormations[seat];
  if(choice?.type==='strengthen'){
   const hero=player.team.find(card=>card.id===choice.heroId);
   hero.stars=Math.min(SERIES_MAX_STARS,clampStars(hero.stars)+1);
   applied[seat]={type:'strengthen',heroId:hero.id,stars:hero.stars,auto:!state.choices[seat]};
  }else if(choice?.type==='replace'){
   const index=player.team.findIndex(card=>card.id===choice.outId);
   const card=cardFor(choice.offerId);
   player.team[index]={...card,cost:0,seriesJoined:state.round+1};
   applied[seat]={type:'replace',offerId:choice.offerId,outId:choice.outId};
   if(formation){const slot=formation.positions.indexOf(index);if(slot>=0)formation.lanes[slot]=preferredLane(card);}
  }
  carry[seat]=formation||null;
 }
 state.history[state.history.length-1].choices=applied;
 state.round++;
 state.phase='battle';state.deadline=null;state.choiceStartsAt=null;state.offers=[[],[]];state.choices=[null,null];
 state.carry=carry;
 return applied;
}

// Formation for the next battle: same slots and lanes, roles from the current team.
export function carriedFormation(room,seat,team){
 const formation=room.seriesState?.carry?.[seat];
 if(!formation||!Array.isArray(formation.positions))return null;
 return {positions:[...formation.positions],lanes:[...formation.lanes],roles:formation.positions.map(index=>team[index]?.role)};
}

export function seriesView(room,seat,{heroInfo=id=>({id})}={}){
 const state=room.seriesState;
 const length=roomSeriesLength(room);
 if(!state)return {length,needed:seriesWinsNeeded(length),round:1,wins:[0,0],battles:0,phase:'battle',history:[]};
 const own=seat===0||seat===1?seat:null;
 const view={length:state.length,needed:state.needed,round:state.round,wins:[...state.wins],battles:state.battles,phase:state.phase,winner:state.phase==='done'?state.winner:undefined,deadline:state.deadline,choiceStartsAt:state.choiceStartsAt||null,
  history:state.history.map(entry=>({round:entry.round,winner:entry.winner,choices:entry.choices?entry.choices.map((choice,index)=>choice&&(index===own||state.phase!=='choice')?{...choice}:choice?{type:choice.type}:null):null}))};
 if(own!==null&&state.phase==='choice'){
  const team=room.players[own].team;
  view.offers=state.offers[own].map(id=>({...heroInfo(id),bond:bondProgress(team,id)}));
  view.chosen=state.choices[own]?{...state.choices[own]}:null;
  view.opponentChosen=!!state.choices[1-own];
 }
 return view;
}
