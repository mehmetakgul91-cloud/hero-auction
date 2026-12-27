import {chooseCommanderFocusEnemy,hasCommanderFocus} from './battle-commander-focus.js';
import {hasCommanderStun,hasCommanderActionStun} from './commander-stun-status.js';
const hasPendingCommanderStun=unit=>hasCommanderStun(unit)||hasCommanderActionStun(unit);
import {getCommanderAbilityCost} from './public/commander-ability-rules.js';
// Server-owned decisions, restricted to information a player can observe.
// Difficulty changes choices, reaction time and the temporary commander profile.
// Combat bonuses/energy still follow the same progression rules as human profiles.
import {commanderTimingReady,recommendedCommanderStyle} from './public/commander-timing.js';
import {COMMANDERS,COMMANDER_STATS,createCommanderProfile,commanderLevelCap} from './arena-commanders.js';
import {battleRoster} from './battle-roster.js';
import {heroBond,countBonds,bondSize,MAX_BOND_COUNT} from './public/team-bonds.js';
import {preferredLane} from './public/preparation-formation.js';

const difficultyOf=value=>['easy','medium','hard'].includes(value)?value:'medium';
const quality={common:1,advanced:2,rare:3,legendary:4};
const heroFor=card=>battleRoster.find(hero=>hero.id===card.id||hero.name===card.name);
const roleFor=card=>heroFor(card)?.role||card.role||'fighter';
const laneFor=card=>preferredLane({role:roleFor(card),laneModifiers:heroFor(card)?.laneModifiers||card.laneModifiers});
// The hero that completes a bond (2nd, or 3rd for a strong bond) carries the
// full bonus; deny it to the rival as well.
const bondValue=(card,bot,human)=>{const id=heroBond(card.id);if(!id)return 0;const size=bondSize(id),own=countBonds(bot.team)[id]||0,rival=countBonds(human.team||[])[id]||0;return (own===size-1?2:own===1?.5:own>=size&&own<MAX_BOND_COUNT?.6:0)+(rival===size-1?1:0);};
const sample=(rng,count)=>Math.min(count-1,Math.max(0,Math.floor(rng()*count)));

export const BOT_COMMANDER_LEVELS=Object.freeze({easy:15,medium:25,hard:40});
export function createBotCommanderProfile(commanderId,difficulty){
 const profile=createCommanderProfile(commanderId);
 const level=BOT_COMMANDER_LEVELS[difficultyOf(difficulty)];
 // Branches are independent gold upgrades, not a shared talent-point budget.
 // The bot spends no currency and never persists this profile to a human account.
 for(const stat of COMMANDER_STATS)profile.levels[stat]=Math.min(level,commanderLevelCap(commanderId,stat));
 return profile;
}

// Both drafted teams are public here. Easy bots keep the plain ability, medium
// bots pick any, hard bots read the rosters like a player following the hint.
export function chooseBotNormalStyle(commanderId,own,rival,difficulty,rng=Math.random){
 const level=difficultyOf(difficulty),roles=team=>team.map(card=>({role:roleFor(card)}));
 return level==='easy'?0:level==='medium'?sample(rng,3):recommendedCommanderStyle(commanderId,roles(own),roles(rival));
}
export function chooseBotCommander(previousId,rng=Math.random,difficulty){
 const available=COMMANDERS.filter(c=>c.id!==previousId);
 return createBotCommanderProfile(available[sample(rng,available.length)].id,difficulty);
}

// Campaign tactics improve by chapter without changing normal bot matches or
// the server-owned difficulty, cost, rewards, stats and hidden deck.
export function campaignBotTactics(stage){
 return Number.isInteger(stage)&&stage>=1&&stage<=10?{cast:stage<=3?'medium':'hard',reactionMs:stage<=3?2500:stage<=7?1500:750}:null;
}
function campaignBid({stage,card,bot,human,round,offer,slots,rank}){
 const roles=bot.team.map(roleFor),role=roleFor(card),count=roles.filter(r=>r===role).length;
 const front=bot.team.filter(c=>laneFor(c)==='front').length;
 const fillsFront=laneFor(card)==='front'&&front<2;
 const fillsSupport=role==='support'&&!roles.includes('support');
 const damage=['fighter','assassin','energy','ranged'].includes(role);
 const fillsDamage=damage&&roles.filter(r=>['fighter','assassin','energy','ranged'].includes(r)).length<2;
 const cardsLeft=10-round,scarce=cardsLeft<=slots+1;
 const reserve=Math.max(0,slots-1)*(scarce?1:2);
 const denial=stage>=4&&rank>=3&&human.credits<=offer+1&&human.team.length<5;
 const value=rank+1+(fillsFront||fillsSupport?2:0)+(fillsDamage?1:0)+(denial?1:0)-(count>=2?2:0)+(stage>=8&&rank===4?1:0)+(stage>=4?bondValue(card,bot,human):0);
 const cap=Math.min(bot.credits-reserve,Math.max(1,value),stage<=3?6:stage<=7?7:8);
 return offer<=cap&&(rank>=2||fillsFront||fillsSupport||fillsDamage||scarce||offer===1);
}
export function chooseBotBid({difficulty,card,bot,human,round=0,topBid=0,campaignStage=null},rng=Math.random){
 const offer=topBid+1,slots=5-bot.team.length;
 if(slots<=0||offer>bot.credits)return false;
 const level=difficultyOf(difficulty),rank=quality[card.rarity]||1;
 if(campaignBotTactics(campaignStage))return campaignBid({stage:campaignStage,card,bot,human,round,offer,slots,rank});
 if(level==='easy')return offer<=3&&rng()<(offer===1?.6:.18);
 // Expected future quality is deliberately not read: the deck is hidden.
 const cardsLeft=10-round,reserve=Math.max(0,slots-1)*2;
 const spending=Math.max(1,bot.credits-reserve);
 if(level==='medium')return offer<=Math.min(spending,rank+1)&&(offer<=2||rng()<.65);
 const role=roleFor(card),roles=bot.team.map(roleFor);
 const fillsGap=(role==='tank'&&!roles.includes('tank'))||(role==='support'&&!roles.includes('support'));
 const duplicatePenalty=roles.filter(r=>r===role).length>=2?1:0;
 const scarcity=cardsLeft<=slots+1;
 const deny=rank>=3&&human.team.length<5&&human.credits<=offer+1;
 const value=rank+1+(fillsGap?1:0)+(deny?1:0)-duplicatePenalty+bondValue(card,bot,human);
 const cap=Math.min(bot.credits,spending,Math.max(1,value));
 return offer<=cap&&(rank>=2||fillsGap||scarcity||offer===1);
}

// Same rule as human automatic preparation: actual per-hero lane bonus,
// then intrinsic role as fallback. A roster may use any 0–5 front/back split.
// Preserve acquisition order so formation cannot silently alter combat priority.
export function chooseBotFormation(cards){
 return {positions:cards.map((_,i)=>i),lanes:cards.map(laneFor),roles:cards.map(roleFor)};
}

export const BOT_REACTION_MS=Object.freeze({easy:9000,medium:4500,hard:1500});
export function chooseBotCast(snapshot,commanderId,difficulty,{now=Date.now(),lastCastAt=0,startedAt=0,side=1,campaignStage=null}={}){
 const tactics=campaignBotTactics(campaignStage),level=tactics?.cast||difficultyOf(difficulty),ability=snapshot?.abilities?.[side];
 if(!ability||snapshot.finished||![0,1].includes(side)||!COMMANDERS.some(c=>c.id===commanderId)||now-Math.max(startedAt,lastCastAt)<(tactics?.reactionMs??BOT_REACTION_MS[level]))return null;
 const available=cast=>(cast!=='ultimate'||!snapshot.ultimateUsed?.[side])&&ability[cast==='ultimate'?'canUseUltimate':'canUseNormal']===true&&(!Number.isFinite(ability[cast==='ultimate'?'ultimateEnergy':'energy'])||ability[cast==='ultimate'?'ultimateEnergy':'energy']>=getCommanderAbilityCost(commanderId,cast));
 const canNormal=available('normal'),canUltimate=level!=='easy'&&available('ultimate');
 if(!canNormal&&!canUltimate)return null;
 const ownTeam=snapshot.teams[side],allies=ownTeam.filter(u=>u.hp>0),enemies=snapshot.teams[1-side].filter(u=>u.hp>0);
 if(!allies.length||!enemies.length)return null;
 let cast=canUltimate?'ultimate':'normal',friendlyTarget=null;
 const missing=allies.reduce((n,u)=>n+Math.max(0,u.maxHp-u.hp),0),maxHp=allies.reduce((n,u)=>n+u.maxHp,0);
 if(cast==='ultimate'&&commanderId==='magic'){
  // Visible attack and status only. Never refresh a scheduled/active surge;
  // prefer an AoE caster on an attack tie, then use a stable public ID tie-break.
  friendlyTarget=[...allies].filter(u=>(u.attack||0)>0&&(!Number.isInteger(u.arcaneSurgeUntilRound)||u.arcaneSurgeUntilRound<snapshot.round))
   .sort((a,b)=>(b.attack||0)-(a.attack||0)||Number(b.role==='energy')-Number(a.role==='energy')||String(a.id).localeCompare(String(b.id)))[0]??null;
  if(!friendlyTarget)cast='normal';
 }else if(cast==='ultimate'&&commanderId==='defense'){
  friendlyTarget=[...allies].sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||String(a.id).localeCompare(String(b.id)))[0];
 }else if(cast==='ultimate'&&commanderId==='support'){
  if(!snapshot.revivalUsed?.[side])friendlyTarget=[...ownTeam].filter(u=>u.hp===0&&u.maxHp>0)
   .sort((a,b)=>(b.power||0)-(a.power||0)||(b.maxHp||0)-(a.maxHp||0)||String(a.id).localeCompare(String(b.id)))[0]??null;
  if(!friendlyTarget)cast='normal';
 }else if(cast==='ultimate'&&commanderId==='attack'){
  const activeOrder=hasCommanderFocus(allies,enemies,snapshot.round);
  if(activeOrder)return null;
 }
 if(cast==='normal'&&!canNormal)return null;
 // Normal healing has no legal effect on a full-health living team, even if
 // a revival ultimate was unavailable or already used earlier in the battle.
 if(commanderId==='support'&&cast==='normal'&&missing<=0)return null;
 if(level==='hard'||tactics){
  const urgent=allies.some(u=>u.hp/u.maxHp<.3);
  if(commanderId==='support'&&cast==='normal'){
   if(missing/maxHp<.15)return null;
  }else if(commanderId==='defense'){
   const shields=allies.reduce((n,u)=>n+(u.shield||0),0);
   if(shields>maxHp*.3&&!urgent)return null;
  }else if(commanderId==='magic'&&cast==='normal'){
   // Do not spend normal energy reapplying the same pending stun.
   const worthwhile=enemies.some(u=>!hasPendingCommanderStun(u));
   if(!worthwhile)return null;

  }
 }
 // Harder bots hold a normal ability for the right moment until energy is nearly full.
 if(cast==='normal'&&(level==='hard'||tactics)&&['attack','defense'].includes(commanderId)&&Number.isFinite(ability.energy)&&ability.energy<85&&!commanderTimingReady({commanderId,teams:snapshot.teams,side,round:snapshot.round}))return null;
 const result={ability:cast};
 if(cast==='ultimate'&&commanderId==='attack')result.targetIds=[chooseCommanderFocusEnemy(enemies).id];
 else if(cast==='ultimate'&&friendlyTarget)result.targetIds=[friendlyTarget.id];
 else if(commanderId==='magic'){
  const ranked=(level==='hard'||tactics)?[...enemies].sort((a,b)=>{
   const value=u=>(u.attack||u.baseAttack||0)*(hasPendingCommanderStun(u)?0:1)*(u.hp/u.maxHp>.2?1:.6);
   return value(b)-value(a)||String(a.id).localeCompare(String(b.id));
  }):enemies;
  result.targetIds=ranked.slice(0,1).map(u=>u.id);
 }
 return result;
}
