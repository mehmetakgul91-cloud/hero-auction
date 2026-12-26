import {captureMagicNormalPower,commanderMagicNormalBudget} from './commander-magic-normal-power.js';
import {captureCommanderFormation} from './public/commander-formation.js';
import {grantCommanderActionStun,expireCommanderStun} from './commander-stun-status.js';
import {COMMANDER_HUNT_ATTACK_RATE,grantCommanderHunt,expireCommanderHunt} from './commander-hunt-status.js';
import {applyHeroDamage,grantLastStand,isLastStandActive} from './battle-hp-damage.js';
import {commanderAbilityStats} from './public/commander-ability-rules.js';
import {commanderNormalPower,commanderNormalBudget,splitCommanderNormalBudget} from './commander-normal-power.js';
import {commanderNormalStyle,commanderTeamFactor,commanderTimingReady,COMMANDER_TIMING_BONUS} from './public/commander-timing.js';
import {commanderShieldAmounts} from './commander-protection-budget.js';
import {grantCommanderFocus,expireCommanderFocus} from './battle-commander-focus.js';
import {grantArcaneSurge,reviveCommanderAlly} from './commander-ultimate-status.js';
function selectedFriendly(allies,targetIds,{dead=false}={}){
 if(!Array.isArray(targetIds)||targetIds.length!==1||typeof targetIds[0]!=='string')throw Error('Select one friendly hero');
 const target=allies.find(u=>u.id===targetIds[0]&&(dead?u.hp===0:u.hp>0));
 if(!target)throw Error(dead?'Select a fallen friendly hero':'Select a living friendly hero');return target;
}
// Focused styles put the whole budget on one hero; the multipliers keep both
// styles of a commander equally strong (measured with tools/commander-balance.mjs).
const FOCUSED=Object.freeze({attack:.88,defense:1,support:2.15});
// Third abilities spend part of the budget on their special effect.
const THIRD=Object.freeze({attack:.9,defense:.6,support:1.45});
export const SUNDER_RATE=.2,STEAL_ENERGY=16,WIND_SPEED=25;
const OVERHEAL_SHIELD=.5;
const sturdiest=units=>[...units].sort((a,b)=>(b.defense||0)-(a.defense||0)||b.hp-a.hp||String(a.id).localeCompare(String(b.id)))[0];
const weakest=units=>[...units].sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||a.hp-b.hp||String(a.id).localeCompare(String(b.id)))[0];
// Pure transaction preparation: no energy, battle flags or input teams mutate.
export function applyLiveCommanderEffect(teams,{side,ability,commanderId,commanderProfile={commanderId},normalBasis,magicPower,enemyFormation,round=1,targetIds,revivalUsed=false,stunVersion=2}){
 if(!Array.isArray(teams)||teams.length!==2||teams.some(t=>!Array.isArray(t))||![0,1].includes(side)||!Number.isInteger(round)||round<1)throw Error('Invalid battle snapshot');
 if(!['normal','ultimate'].includes(ability))throw Error('Invalid ability');
 if(!['attack','defense','magic','support'].includes(commanderId))throw Error('Invalid commander');
 const next=structuredClone(teams),allies=next[side].filter(u=>u.hp>0),enemies=next[1-side].filter(u=>u.hp>0);
 if(!allies.length||!enemies.length)throw Error('Battle already finished');
 const stats=commanderAbilityStats(commanderProfile);if(commanderProfile.commanderId!==commanderId)throw Error('Invalid commander profile');
 const strong=ability==='ultimate',rate=strong?stats.ultimateRate:stats.normalRate,log=[],impacts=[];let value=0,nextRevivalUsed=revivalUsed;
 const style=strong?0:commanderNormalStyle(commanderProfile),focused=style===1,special=style===2,match=strong?1:commanderTeamFactor(commanderProfile,next,side);
 let energySteal=0;
 const timing=!strong&&commanderTimingReady({commanderId,teams:next,side,round,targetId:targetIds?.[0]});
 const boost=(timing?1+COMMANDER_TIMING_BONUS[commanderId]:1)*match;
 if(commanderId==='attack'&&strong){
  if(!Array.isArray(targetIds)||targetIds.length!==1||typeof targetIds[0]!=='string')throw Error('Select one living enemy hero');
  const selected=enemies.find(unit=>unit.id===targetIds[0]);if(!selected)throw Error('Selected enemy is no longer alive or is invalid');
  const focused=grantCommanderFocus(allies,enemies,round,selected.id);if(!focused)throw Error('Focus order already active');value=focused.allyIds.length;
  impacts.push({target:focused.targetId,kind:'focus',value:focused.allyIds.length,untilDeath:true});
  for(const ally of allies){grantCommanderHunt(ally);impacts.push({target:ally.id,kind:'hunt-buff',value:COMMANDER_HUNT_ATTACK_RATE*100,nextAttack:true});}
 }else if(commanderId==='attack'){
  const total=commanderNormalBudget(normalBasis??commanderNormalPower(next[side]),commanderProfile,boost*(focused?FOCUSED.attack:special?THIRD.attack:1));
  const victims=focused?[weakest(enemies)]:special?[sturdiest(enemies)]:enemies,budget=splitCommanderNormalBudget(total,victims.length);
  for(const[index,u]of victims.entries()){
   const hit=applyHeroDamage(u,budget[index],{round,allies:next[1-side]});value+=hit.damage;
   impacts.push({target:u.id,kind:'damage',value:hit.damage,absorbed:hit.absorbed,...(hit.guardTriggered?{guardTriggered:true}:{}),...(hit.lastStandImmortalUntilRound?{lastStandTriggeredRound:hit.lastStandTriggeredRound,lastStandImmortalUntilRound:hit.lastStandImmortalUntilRound}:{}),...(hit.arcaneTransfer?{arcaneTransfer:hit.arcaneTransfer}:{})});
   log.push({round,side,actor:'commander:'+side,action:'commander-hit',target:u.id,value:hit.damage,absorbed:hit.absorbed,rawDamage:budget[index],damageType:'commander',...(hit.guardTriggered?{guardTriggered:true}:{}),...(hit.lastStandImmortalUntilRound?{lastStandTriggeredRound:hit.lastStandTriggeredRound,lastStandImmortalUntilRound:hit.lastStandImmortalUntilRound}:{}),...(hit.arcaneTransfer?{arcaneTransfer:hit.arcaneTransfer}:{})});
  }
  if(special&&victims[0].hp>0){
   const u=victims[0],before=u.defense||0,rate=SUNDER_RATE*match;u.defense=Math.max(5,Math.floor(before*(1-rate)));
   if(u.defense<before)impacts.push({target:u.id,kind:'sunder',value:Math.round((1-u.defense/before)*100)});
  }
 }else if(commanderId==='defense'){
  // Validate the chosen own living ally before preparing any shield effects.
  const selected=strong?selectedFriendly(next[side],targetIds):null;
  const amounts=strong?commanderShieldAmounts(allies,rate):splitCommanderNormalBudget(commanderNormalBudget(normalBasis??commanderNormalPower(next[side]),commanderProfile,boost*(focused?FOCUSED.defense:special?THIRD.defense:1)),focused?1:allies.length);
  for(const[index,u]of (focused?[weakest(allies)]:allies).entries()){const each=amounts[index];u.shield=(u.shield||0)+each;value+=each;if(each>0){impacts.push({target:u.id,kind:'shield',value:each});if(special){u.commanderThorns=(u.commanderThorns||0)+each;impacts.push({target:u.id,kind:'thorns',value:each});}}}
  if(strong){
   // Never accumulate several simultaneous death guards or refresh a live one.
   const already=allies.some(u=>isLastStandActive(u,round));
   if(!already){if(grantLastStand(selected,round))impacts.push({target:selected.id,kind:'guard',value:1,immortalRounds:selected.lastStandImmortalRounds});}
  }
 }else if(commanderId==='support'&&strong){
  if(revivalUsed)throw Error('Revival already used this battle');
  const target=selectedFriendly(next[side],targetIds,{dead:true}),revived=reviveCommanderAlly(target,round);value=revived.value;nextRevivalUsed=true;
  impacts.push({target:target.id,kind:'revive',value});
  log.push({round,side,actor:'commander:'+side,action:'commander-revive',target:target.id,value,canActFromRound:target.canActFromRound});
 }else if(commanderId==='support'){
  const dose=commanderNormalBudget(normalBasis??commanderNormalPower(next[side]),commanderProfile,boost*(focused?FOCUSED.support:special?THIRD.support:1));
  const recipients=[...allies].sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp||(b.maxHp-b.hp)-(a.maxHp-a.hp));
  for(const [index,u] of (focused||special?recipients.slice(0,1):recipients).entries()){
   const amount=index===0?dose:Math.floor(dose/2),healed=Math.max(0,Math.min(amount,u.maxHp-u.hp));
   // Healing beyond full health is not wasted: half of it becomes a shield.
   const shield=Math.floor((amount-healed)*OVERHEAL_SHIELD);
   if(healed){u.hp+=healed;value+=healed;impacts.push({target:u.id,kind:'heal',value:healed});}
   if(shield){u.shield=(u.shield||0)+shield;impacts.push({target:u.id,kind:'shield',value:shield});}
  }
  if(special){
   const ready=allies.filter(u=>u.commanderHuntNextAttack!==true),u=[...(ready.length?ready:allies)].sort((a,b)=>(b.attack||0)-(a.attack||0)||String(a.id).localeCompare(String(b.id)))[0];
   grantCommanderHunt(u);const before=u.speed||0;u.speed=Math.max(before,Math.min(150,before+Math.round(WIND_SPEED*match)));
   impacts.push({target:u.id,kind:'hunt-buff',value:COMMANDER_HUNT_ATTACK_RATE*100,nextAttack:true},{target:u.id,kind:'haste',value:u.speed-before});
  }
 }else if(strong){
  const target=selectedFriendly(next[side],targetIds);
  if(!grantArcaneSurge(target,round))throw Error('Hero already has active arcane surge');
  value=target.arcaneSurgeBonusAttack;impacts.push({target:target.id,kind:'buff',value,fromRound:target.arcaneSurgeFromRound,untilRound:target.arcaneSurgeUntilRound});
 }else{
  if(!Array.isArray(targetIds)||targetIds.length!==1||typeof targetIds[0]!=='string'||!enemies.some(u=>u.id===targetIds[0]))throw Error('Invalid magic targets');
  const target=enemies.find(u=>u.id===targetIds[0]);
  // Live and legacy engines supply immutable battle-start values. Defaults are
  // only for this pure helper's standalone fixtures, never HTTP cast inputs.
  const budget=commanderMagicNormalBudget(magicPower??captureMagicNormalPower(next[side]),{...commanderProfile,levels:{attack:0,defense:0,magic:0,support:0,...commanderProfile.levels}},boost);
  const formation=enemyFormation??captureCommanderFormation(next[1-side]);
  const neighborIds=formation[target.id];
  if(!Array.isArray(neighborIds))throw Error('Invalid commander formation');
  // Capture living occupants before the primary hit triggers death transfers.
  // Dead fixed slots stay empty and never redirect damage to a farther hero.
  const areaTargets=neighborIds.map(id=>enemies.find(unit=>unit.id===id)).filter(Boolean);
  for(const [index,victim] of [target,...areaTargets].entries()){
   const rawDamage=index===0?budget.mainDamage:budget.areaDamage;
   const hit=applyHeroDamage(victim,rawDamage,{round,allies:next[1-side]});value+=hit.damage;
   const metadata={...(hit.guardTriggered?{guardTriggered:true}:{}),...(hit.lastStandImmortalUntilRound?{lastStandTriggeredRound:hit.lastStandTriggeredRound,lastStandImmortalUntilRound:hit.lastStandImmortalUntilRound}:{}),...(hit.arcaneTransfer?{arcaneTransfer:hit.arcaneTransfer}:{})};
   impacts.push({target:victim.id,kind:'damage',value:hit.damage,absorbed:hit.absorbed,...metadata});
   log.push({round,side,actor:'commander:'+side,action:'commander-hit',target:victim.id,value:hit.damage,absorbed:hit.absorbed,rawDamage,damageType:'commander',...metadata});
  }
  if(special){energySteal=Math.round(STEAL_ENERGY*match);impacts.push({target:target.id,kind:'energy-steal',value:energySteal});}
  if(target.hp>0&&!style){grantCommanderActionStun(target,stunVersion===2?round:undefined);impacts.push({target:target.id,kind:'stun',value:1,nextAction:true,...(stunVersion===2?{stunVersion:2,blockedRound:target.commanderStunBlockedRound,passiveSilence:true}:{}),...(target.heroActionClockVersion===1?{heroActionClockVersion:1}:{})});}
 }
 expireCommanderFocus(next,round);
 expireCommanderHunt(next);expireCommanderStun(next,round);
 log.push({round,side,actor:'commander:'+side,action:'commander-'+commanderId+'-'+ability,value,impacts,...(commanderId==='attack'&&strong?{focusUntilDeath:true}:{}),...(timing?{timing:true}:{}),...(style||Number.isInteger(commanderProfile.normalStyle)&&!strong?{normalStyle:style,teamFactor:match}:{}),commanderLevel:stats.level,abilityBonusPercent:stats.bonusPercent});
 return {teams:next,log,revivalUsed:nextRevivalUsed,...(energySteal?{energySteal}:{}),finished:next.some(team=>team.every(u=>u.hp<=0))};
}
