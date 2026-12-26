// Commander progression. Currency spending is validated and persisted server-side.
import {commanderGoldUpgradeCost} from './public/commander-economy.js';
export const COMMANDER_STATS=Object.freeze(['attack','defense','magic','support']);
export const COMMANDER_SPECIALTY_MAX_LEVEL=40;
export const COMMANDER_OTHER_MAX_LEVEL=COMMANDER_SPECIALTY_MAX_LEVEL;
export const COMMANDERS=Object.freeze([
 {id:'attack',name:'Saldırı Komutanı',icon:'⚔️',description:'Savaşçı ve suikastçı kahramanlarını güçlendirir',specialty:'attack'},
 {id:'defense',name:'Savunma Komutanı',icon:'🛡️',description:'Tank kahramanlarını güçlendirir',specialty:'defense'},
 {id:'magic',name:'Büyücü Komutanı',icon:'🔮',description:'Enerji kahramanlarını güçlendirir',specialty:'magic'},
 {id:'support',name:'Destek Komutanı',icon:'💚',description:'Destek kahramanlarını güçlendirir',specialty:'support'}
]);
export function resolveCommander(id){return COMMANDERS.find(c=>c.id===id)||null;}
export function commanderLevelCap(commanderId,stat){
 const commander=resolveCommander(commanderId);
 if(!commander||!COMMANDER_STATS.includes(stat))throw Error('Geçersiz komutan veya geliştirme alanı');
 return COMMANDER_SPECIALTY_MAX_LEVEL;
}
export function createCommanderProfile(commanderId){
 if(!resolveCommander(commanderId))throw Error('Geçersiz komutan');
 return {commanderId,levels:{attack:0,defense:0,magic:0,support:0}};
}
export function validateCommanderProfile(profile){
 if(!profile||!resolveCommander(profile.commanderId))throw Error('Geçersiz komutan profili');
 if(![undefined,0,1,2].includes(profile.normalStyle))throw Error('Geçersiz komutan becerisi');
 if(!profile.levels||COMMANDER_STATS.some(stat=>!Number.isInteger(profile.levels[stat])||profile.levels[stat]<0||profile.levels[stat]>COMMANDER_SPECIALTY_MAX_LEVEL))throw Error('Geçersiz komutan seviyesi');
 return profile;
}
export function commanderUpgradeCost(currentLevel){
 return commanderGoldUpgradeCost(currentLevel);
}
export function previewCommanderUpgrade(profile,stat,gold){
 validateCommanderProfile(profile);
 if(!COMMANDER_STATS.includes(stat))throw Error('Geçersiz geliştirme alanı');
 if(!Number.isSafeInteger(gold)||gold<0)throw Error('Geçersiz altın bakiyesi');
 if(profile.levels[stat]>=commanderLevelCap(profile.commanderId,stat))throw Error('Geliştirme sınırı');
 const cost=commanderUpgradeCost(profile.levels[stat]);
 if(gold<cost)throw Error('Yetersiz altın');
 return {profile:{commanderId:profile.commanderId,levels:{...profile.levels,[stat]:profile.levels[stat]+1}},cost,remainingGold:gold-cost};
}
export function commanderStatBonus(profile,stat){
 validateCommanderProfile(profile);
 if(!COMMANDER_STATS.includes(stat))throw Error('Geçersiz geliştirme alanı');
 // Stored off-specialty upgrades remain available when that commander is selected.
 return stat===profile.commanderId?Math.min(profile.levels[stat],COMMANDER_SPECIALTY_MAX_LEVEL)*.005:0;
}
export function applyCommanderSupport(team,commanderOrProfile){
 if(!commanderOrProfile)return team;
 const profile=typeof commanderOrProfile==='string'?createCommanderProfile(commanderOrProfile):commanderOrProfile;
 validateCommanderProfile(profile);
 // Scale the matching combat stat, not card power. Keep fractional stats;
 // damage/healing round at their existing final calculation boundary.
 for(const hero of team){
  const role=hero.role;
  if(role==='fighter'||role==='assassin'){
   const bonus=commanderStatBonus(profile,'attack');
   if(bonus)hero.attack=Math.max(1,Number((hero.attack*(1+bonus)).toFixed(6)));
  }else if(role==='tank'){
   const bonus=commanderStatBonus(profile,'defense');
   if(bonus)hero.defense=Math.max(1,Number((hero.defense*(1+bonus)).toFixed(6)));
  }else if(role==='energy'){
   const bonus=commanderStatBonus(profile,'magic');
   if(bonus)hero.attack=Math.max(1,Number((hero.attack*(1+bonus)).toFixed(6)));
  }else if(role==='support'){
   const bonus=commanderStatBonus(profile,'support');
   if(bonus)hero.commanderHealingBonus=bonus;
  }
 }
 return team;
}
