import {validateHeroAbility} from './public/hero-ability-rules.js';
// Hero Auction 2.0 roster adapter. Does not modify the classic auction.
import fs from 'node:fs';
const roster=JSON.parse(fs.readFileSync(new URL('./battle-roster.json',import.meta.url),'utf8'));
import {simulateBattle} from './battle-engine.js';
for(const hero of roster.characters){validateHeroAbility(hero);Object.freeze(hero.active?.signature);Object.freeze(hero.active);Object.freeze(hero.passive);Object.freeze(hero.laneModifiers);}
const byId=new Map(roster.characters.map(hero=>[hero.id,hero]));
export const battleRoster=Object.freeze(roster.characters.map(hero=>Object.freeze({...hero})));
export function battleCard(card){
  const id=String(card?.id||'').toLowerCase();
  const hero=byId.get(id);
  if(!hero)throw new Error('Character is not in the Hero Auction 2.0 roster: '+id);
  if(!Number.isInteger(card.power)||card.power<1||card.power>100)throw new Error('Invalid character power: '+id);
  return {...card,id:hero.id,name:hero.name,universe:hero.universe,role:card.role??hero.role,active:hero.active,passive:hero.passive,specialty:hero.specialty,laneModifiers:hero.laneModifiers};
}
export function battlePool(catalogue,universe='mixed'){
  if(!['mixed','original'].includes(universe))throw new Error('Unsupported battle universe');
  return battleRoster.filter(hero=>universe==='mixed'||hero.universe===universe)
    .map(hero=>catalogue.get(hero.id)).filter(Boolean);
}
export function simulateRosterBattle(teamA,teamB,options){
  return simulateBattle(teamA.map(battleCard),teamB.map(battleCard),options);
}
