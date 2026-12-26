import {createUltimateTargetWindow} from './commander-ultimate-target-window.js';
import {applyLiveCommanderEffect} from './commander-live-effects.js';
import {commanderTargetMode,isCommanderTargetEligible} from './public/commander-magic-target-picker.js';
import {COMMANDER_ENTRANCE_MS} from './public/commander-timing.js';
import {commanderAbilityStats,getCommanderAbilityCost} from './public/commander-ability-rules.js';
// Experimental server-owned arena registry. Never exposes direct hero-action inputs.
// Route activation must wait until all hero mechanics reach legacy parity.
import {createLiveArenaSession,castDuringLiveArena,stepLiveArenaHero,advanceLiveArenaRound,viewLiveArenaSession} from './commander-live-arena-session.js';
import {COMMANDER_EFFECT_MS,viewLiveCommanderAbilities} from './commander-live-abilities.js';
export function createLiveArenaRegistry({ultimateTargetWindows=false}={}){
 const matches=new Map();
 function requireMatch(key,token){
  const entry=matches.get(key);
  if(!entry||typeof token!=='string'||!entry.tokens.includes(token))throw Error('Unauthorized live arena');
  return {entry,side:entry.tokens.indexOf(token)};
 }
 return {
  register({matchKey,tokens,combat,options={},timeline=null}){
   if(typeof matchKey!=='string'||!matchKey||!Array.isArray(tokens)||tokens.length!==2||tokens.some(t=>typeof t!=='string'||!t)||tokens[0]===tokens[1]||matches.has(matchKey))throw Error('Invalid live arena registration');
   const session=createLiveArenaSession(combat,options);
   matches.set(matchKey,{tokens:[...tokens],session,timeline,wallEffectUntil:0,...(ultimateTargetWindows?{targeting:createUltimateTargetWindow()}:{})});
   return true;
  },
  snapshot({matchKey,token,sinceVersion=0,now=Date.now()}){
   const {entry,side}=requireMatch(matchKey,token);
   if(!Number.isFinite(now))throw Error('Invalid snapshot time');
   const window=entry.targeting?.view(now),activeWall=entry.targeting?.activeTime(now)??now;
   const combatNow=entry.timeline?entry.timeline.time(activeWall):activeWall;
   const abilities=entry.session.combat.abilities;
   const own=viewLiveCommanderAbilities(abilities,side,combatNow);
   if(entry.timeline){
    own.combatNormalCooldownMs=own.normalCooldownMs;
    own.normalCooldownMs=own.cooldownMs=entry.timeline.wallDuration(own.normalCooldownMs);
    own.normalCooldownUntil=own.cooldownUntil=now+own.normalCooldownMs;
    own.combatEffectLockMs=own.effectLockMs;
    own.effectLockMs=Math.max(entry.timeline.wallDuration(own.effectLockMs),Math.max(0,entry.wallEffectUntil-now));
    own.effectUntil=now+own.effectLockMs;
    own.canUseNormal=own.canUseNormal&&own.effectLockMs===0;
    own.canUseUltimate=own.canUseUltimate&&own.effectLockMs===0;
   }
   if(entry.targeting){
    Object.assign(own,entry.targeting.status(side,now));
    own.canUseNormal=own.canUseNormal&&!window;
    own.canUseUltimate=own.canUseUltimate&&!window&&!own.ultimateTargetLocked&&!own.ultimateTargetRetryMs;
   }
   const ultimateTargeting=window?{side:window.side,deadline:window.deadline,...(window.side===side?{id:window.id}:{})}:null;
   const rivalCost=getCommanderAbilityCost(entry.session.combat.commanders[1-side].commanderId,'ultimate'),rivalCharge=abilities.ultimateEnergy[1-side];
   // A coarse warning only: exact rival energy is never added here.
   const rivalUltimate=abilities.ultimateUsed?.[1-side]?'used':rivalCharge>=rivalCost?'ready':rivalCharge>=rivalCost*.75?'near':'charging';
   return {rivalUltimate,...viewLiveArenaSession(entry.session,{sinceVersion}),...(entry.targeting?{ultimateTargeting,activeWallTime:activeWall,cinematicHoldMs:entry.targeting.holdRemaining(now)}:{}),...(entry.timeline?{combatTime:combatNow,presentationDurationMs:entry.timeline.duration}:{}),side,commanderId:entry.session.combat.commanders[side].commanderId,abilityStats:commanderAbilityStats(entry.session.combat.commanders[side]),abilities:[0,1].map(i=>i===side?own:{energy:null,ultimateEnergy:null,normalCooldownMs:null,normalCooldownUntil:null,cooldownMs:null,cooldownUntil:null,finished:entry.session.combat.finished})};
  },
  openUltimate({matchKey,token,requestId,now=Date.now()}){
   const {entry,side}=requireMatch(matchKey,token);
   if(!entry.targeting)throw Error('Ulti hedef seçimi kullanılamıyor.');
   if(typeof requestId!=='string'||!/^[-a-zA-Z0-9_]{8,80}$/.test(requestId)||!Number.isFinite(now))throw Error('Invalid ultimate target request');
   const window=entry.targeting.view(now);
   if(window?.side===side&&window.id===requestId)return {duplicate:true};
   if(window)throw Error('Bir ulti hedefi zaten seçiliyor.');
   const {combat}=entry.session, commanderId=combat.commanders[side].commanderId;
   const activeWall=entry.targeting.activeTime(now), combatNow=entry.timeline?entry.timeline.time(activeWall):activeWall;
   const own=viewLiveCommanderAbilities(combat.abilities,side,combatNow);
   if(combat.finished||!own.canUseUltimate||now<entry.wallEffectUntil)throw Error('Ulti henüz hazır değil.');
   const mode=commanderTargetMode(commanderId,'ultimate');
   const targets=combat.teams[mode==='enemy-alive'?1-side:side];
   const targetIds=targets.filter(hero=>isCommanderTargetEligible(hero,mode,{})).map(hero=>[hero.id]);
   const valid=targetIds.some(ids=>{
    try{
     applyLiveCommanderEffect(combat.teams,{side,ability:'ultimate',commanderId,commanderProfile:combat.commanders[side],round:combat.round,targetIds:ids,revivalUsed:!!combat.revivalUsed?.[side]});return true;
    }catch{return false;}
   });
   if(!valid)throw Error('Ulti için uygun hedef yok.');
   return entry.targeting.open({side,id:requestId,now});
  },
  cast({matchKey,token,ability,requestId,targetIds,targetWindowId,trustedAutoTarget=false,now=Date.now()}){
   const {entry,side}=requireMatch(matchKey,token);
   if(!Number.isFinite(now))throw Error('Invalid cast time');
   const abilities=entry.session.combat.abilities, duplicate=abilities.requests.has(side+':'+requestId);
   const window=entry.targeting?.view(now),activeWall=entry.targeting?.activeTime(now)??now;
   if(entry.targeting&&!duplicate){
    if(ability==='ultimate'&&!trustedAutoTarget){
     entry.targeting.assertOwner({side,id:targetWindowId,now});
    }else if(window)throw Error('Ulti hedefi seçilirken savaş duraklatıldı.');
   }
   const combatNow=entry.timeline?entry.timeline.time(activeWall):activeWall;
   // Keep the original tactical lock plus the real cinematic floor. A slower
   // hero pace must not make normal→ultimate or opposing casts legal earlier.
   if(!duplicate&&now<entry.wallEffectUntil)throw Error('Komutan efekti sürüyor. Efektin bitmesini bekle.');
   const result=castDuringLiveArena(entry.session,{side,ability,requestId,targetIds,matchKey,now:combatNow});
   if(!result.duplicate){
    if(ability==='ultimate'&&!trustedAutoTarget)entry.targeting?.close(now);
    if(entry.timeline)entry.wallEffectUntil=now+COMMANDER_EFFECT_MS;
    if(ability==='ultimate'&&entry.timeline&&entry.targeting){
     entry.targeting.hold(now,COMMANDER_ENTRANCE_MS);entry.wallEffectUntil=now+COMMANDER_ENTRANCE_MS;
     // Combat time is frozen, so the wall clock above is the whole effect lock.
     abilities.effectUntil=combatNow;
    }
   }
   if(!entry.timeline)return result;
   if(Number.isFinite(result.normalCooldownMs)){
    const remaining=entry.timeline.wallDuration(result.normalCooldownMs);
    return {...result,combatTime:combatNow,combatNormalCooldownMs:result.normalCooldownMs,normalCooldownMs:remaining,normalCooldownUntil:now+remaining,cooldownUntil:now+remaining};
   }
   return {...result,combatTime:combatNow};
  },
  stepServerHero(matchKey,now=Date.now()){
   const entry=matches.get(matchKey);
   if(!entry)throw Error('Unknown live arena');
   if(entry.targeting?.view(now))throw Error('Live arena targeting is paused');
   return stepLiveArenaHero(entry.session);
  },
  advanceServerRound(matchKey,now=Date.now()){
   const entry=matches.get(matchKey);
   if(!entry)throw Error('Unknown live arena');
   if(entry.targeting?.view(now))throw Error('Live arena targeting is paused');
   return advanceLiveArenaRound(entry.session);
  },
  remove(matchKey){return matches.delete(matchKey)}
 };
}
