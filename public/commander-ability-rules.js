import {commanderTimingText} from './commander-timing.js';
import {commanderMagicNormalDescription} from './commander-magic-presentation.js';
import {commanderUltimateName,commanderUltimateDescription} from './commander-ultimate-presentation.js';
// Shared presentation and server rules. The server supplies the saved profile.
export const COMMANDER_ABILITY_COSTS=Object.freeze({normal:40,ultimate:85});
// Compatibility table above remains for isolated legacy fixtures; gameplay uses
// the authenticated commander's per-archetype cost through these functions.
export const COMMANDER_NORMAL_COSTS=Object.freeze({attack:40,defense:40,magic:60,support:40});
export const COMMANDER_ULTIMATE_COSTS=Object.freeze({attack:75,defense:85,magic:100,support:90});
export function getUltimateEnergyCost(commanderId){
 if(!Object.hasOwn(COMMANDER_ULTIMATE_COSTS,commanderId))throw Error('Invalid commander');
 return COMMANDER_ULTIMATE_COSTS[commanderId];
}
export function getCommanderAbilityCost(commanderId,ability){
 const ultimate=getUltimateEnergyCost(commanderId);
 if(ability==='normal')return COMMANDER_NORMAL_COSTS[commanderId];
 if(ability==='ultimate')return ultimate;
 throw Error('Invalid commander ability');
}
export const COMMANDER_START_ENERGY=30;
export const COMMANDER_ROUND_ENERGY=15;
export const COMMANDER_LEVEL_EFFECT_BONUS=.01;
// Normal abilities add a small level base to a fixed battle-start role share.
const rates={attack:[.20,.30],defense:[.17,.11],magic:[.07,.40],support:[.20,.30]};
// Levels help, but must never decide a match on their own.
export const COMMANDER_LEVEL_FLAT=.4;
export const COMMANDER_LEVELS_PER_ENERGY=8;
// Extra energy per round for a side that is at least two living heroes behind.
export const COMMANDER_COMEBACK_ENERGY=5;
export const COMMANDER_COMEBACK_GAP=2;
export function commanderComebackEnergy(teams,side){
 const alive=i=>teams?.[i]?.filter(u=>u.hp>0).length??0;
 return alive(1-side)-alive(side)>=COMMANDER_COMEBACK_GAP?COMMANDER_COMEBACK_ENERGY:0;
}
export function commanderAbilityStats(profile){
 const base=rates[profile?.commanderId];if(!base)throw Error('Invalid commander');
 const level=profile.levels?.[profile.commanderId]??0;
 if(!Number.isInteger(level)||level<0||level>40)throw Error('Invalid commander ability level');
 const multiplier=1+level*COMMANDER_LEVEL_EFFECT_BONUS;
 return {level,bonusPercent:level,energyPerRound:COMMANDER_ROUND_ENERGY+Math.floor(level/COMMANDER_LEVELS_PER_ENERGY),normalBase:Math.round(level*COMMANDER_LEVEL_FLAT),normalRate:base[0],ultimateRate:Number((base[1]*multiplier).toFixed(4))};
}
export function commanderEnergyPerRound(profile){return profile?commanderAbilityStats(profile).energyPerRound:COMMANDER_ROUND_ENERGY;}
export function commanderRoundEnergy(previous,round,profile){return round===1?COMMANDER_START_ENERGY:Math.min(100,previous+commanderEnergyPerRound(profile));}
export function commanderAbilityDescription(profile){
 const stats=commanderAbilityStats(profile),normal=(stats.normalRate*100).toLocaleString('tr-TR',{maximumFractionDigits:2});
 const fixed='Savaş başındaki değerler sabitlenir; sonraki ölümler, güçlendirmeler ve zayıflatmalar bu hesabı değiştirmez.';
 const text={
  attack:`Normal: ${stats.normalBase} + (%${normal} × savaş başındaki savaşçı ve suikastçıların toplam saldırısı) kadar toplam hasar yaşayan düşmanlara bölünür. ${fixed}`,
  defense:`Normal: ${stats.normalBase} + (%${normal} × savaş başındaki tankların toplam savunması) kadar toplam kalkan yaşayan müttefiklere paylaştırılır. ${fixed}`,
  support:`Normal: ${stats.normalBase} + (%${normal} × savaş başındaki desteklerin toplam ham şifa gücü) kadar şifayı can oranı en düşük yaşayan müttefike, yarısını diğer yaşayan müttefiklerin her birine verir; canı dolan kahramana fazla gelen şifanın yarısı kalkana dönüşür. Ham şifa gücü = saldırı × temel şifa oranı; komutan şifa bonusu dahil değildir. ${fixed}`,
  magic:'Normal: '+commanderMagicNormalDescription()+' '+fixed
 };
 return text[profile.commanderId]+' Normal beceri '+getCommanderAbilityCost(profile.commanderId,'normal')+' normal enerji harcar; ulti dolumu azalmaz. Nihai ('+getUltimateEnergyCost(profile.commanderId)+' ulti dolumu): '+commanderUltimateName(profile.commanderId)+'. '+commanderUltimateDescription(profile.commanderId)+' '+commanderTimingText(profile.commanderId);
}
