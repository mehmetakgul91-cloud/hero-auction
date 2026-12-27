// Shared series rules. Server owns every roll, offer and result; the browser
// only reads these constants to describe the same numbers to the player.
import {heroBond,countBonds,bondSize,MAX_BOND_COUNT} from './team-bonds.js';

export const SERIES_LENGTHS=Object.freeze([1,3,5,7]);
export const DEFAULT_SERIES_LENGTH=3;
export const SERIES_STAR_BONUS=.20;
export const SERIES_MAX_STARS=2;
export const SERIES_CHOICE_MS=30000;
// Time to read the battle result before the 30 second choice timer starts.
export const SERIES_REVIEW_MS=8000;
export const SERIES_OFFERS=3;
export const SERIES_LOSER_OFFERS=4;
export const SERIES_LOSER_GOLD_PER_ROUND=20;
// One-battle rewards equal the existing settlement: online 120, bot 100/125/175.
export const SERIES_BASE_GOLD=Object.freeze({1:100,3:200,5:300,7:400});
export const SERIES_GOLD_FACTOR=Object.freeze({easy:1,medium:1.25,hard:1.75,online:1.2});
// Chances per 10,000.
export const SERIES_DUST_CHANCE=Object.freeze({1:0,3:3000,5:5000,7:7500});
export const SERIES_DUST_RANGE=Object.freeze([5,15]);
export const SERIES_DIAMOND_CHANCE=Object.freeze({1:0,3:0,5:1000,7:2000});

export const isSeriesLength=value=>SERIES_LENGTHS.includes(value);
export function normalizeSeriesLength(value,fallback=DEFAULT_SERIES_LENGTH){
 const n=Number(value);
 return isSeriesLength(n)?n:fallback;
}
export const seriesWinsNeeded=length=>Math.floor(normalizeSeriesLength(length)/2)+1;
// Drawn battles score nobody; two extra battles keep a drawn series finite.
export const seriesMaxBattles=length=>normalizeSeriesLength(length)+2;
export const clampStars=stars=>Math.max(0,Math.min(SERIES_MAX_STARS,Number.isInteger(stars)?stars:0));
export const starMultiplier=stars=>1+SERIES_STAR_BONUS*clampStars(stars);

// Winner of the series so far, or undefined while it is still running.
// null means a drawn series (only after the battle cap).
export function seriesOutcome({length,wins=[0,0],battles=0}){
 const needed=seriesWinsNeeded(length);
 if(wins[0]>=needed)return 0;
 if(wins[1]>=needed)return 1;
 if(battles>=seriesMaxBattles(length))return wins[0]===wins[1]?null:wins[0]>wins[1]?0:1;
 return undefined;
}

export function seriesGold(length,kind){
 const factor=SERIES_GOLD_FACTOR[kind];
 if(!factor)throw Error('Invalid series reward kind');
 return Math.round(SERIES_BASE_GOLD[normalizeSeriesLength(length)]*factor);
}
// Extra gold on top of the existing one-battle settlement for the winner.
export const seriesBonusGold=(length,kind)=>seriesGold(length,kind)-seriesGold(1,kind);

export function rollSeriesChance(length,randomInt){
 length=normalizeSeriesLength(length);
 const roll=max=>{const n=randomInt(max);if(!Number.isInteger(n)||n<0||n>=max)throw Error('Invalid series random value');return n};
 // Always draw all three numbers so one chance never shifts another.
 const dustRoll=roll(10000),dustAmount=SERIES_DUST_RANGE[0]+roll(SERIES_DUST_RANGE[1]-SERIES_DUST_RANGE[0]+1),diamondRoll=roll(10000);
 return {magicDust:dustRoll<SERIES_DUST_CHANCE[length]?dustAmount:0,diamonds:diamondRoll<SERIES_DIAMOND_CHANCE[length]?1:0};
}

// How an offer would move the team's bonds once it replaces `outId`.
export function bondProgress(team,heroId){
 const bond=heroBond(heroId);if(!bond)return null;
 const count=(countBonds(team)[bond]||0)+1,size=bondSize(bond);
 return {bond,count:Math.min(count,MAX_BOND_COUNT),size,completes:count===size,strengthens:count>size&&count<=MAX_BOND_COUNT};
}

// Disjoint offers for both seats from heroes that no team holds.
export function seriesOffers({pool,teams,counts=[SERIES_OFFERS,SERIES_OFFERS],randomInt}){
 const taken=new Set(teams.flat().map(card=>card.id));
 const available=pool.filter(id=>!taken.has(id));
 const pickIndex=list=>randomInt(list.length);
 const offers=[[],[]];
 for(let seat=0;seat<2;seat++){
  const team=teams[seat];
  // At least one offer moves one of this team's bonds forward when possible.
  const helpful=available.filter(id=>{const bond=heroBond(id);return bond&&(countBonds(team)[bond]||0)>=1;});
  if(helpful.length&&counts[seat]>0){const id=helpful[pickIndex(helpful)];offers[seat].push(id);available.splice(available.indexOf(id),1);}
  while(offers[seat].length<counts[seat]&&available.length){const index=pickIndex(available);offers[seat].push(available[index]);available.splice(index,1);}
 }
 return offers;
}

// Effective power for comparisons (stars included).
const effective=card=>(Number(card.power)||0)*starMultiplier(card.stars);

// Timeout fallback: strengthen the strongest hero that can still take a star.
export function defaultSeriesChoice(team){
 const candidates=team.filter(card=>clampStars(card.stars)<SERIES_MAX_STARS).sort((a,b)=>effective(b)-effective(a));
 return candidates.length?{type:'strengthen',heroId:candidates[0].id}:null;
}

// Computer choice: complete a bond when an offer does it, otherwise strengthen
// the best hero of a completed bond, otherwise the strongest hero.
export function chooseBotSeriesChoice({team,offers,difficulty='medium',powerOf,random=Math.random}){
 if(difficulty==='easy'&&random()<.35){
  if(offers.length&&random()<.5){const offerId=offers[Math.floor(random()*offers.length)];const out=team[Math.floor(random()*team.length)];return {type:'replace',offerId,outId:out.id};}
  return defaultSeriesChoice(team);
 }
 const counts=countBonds(team);
 for(const offerId of offers){
  const bond=heroBond(offerId);if(!bond)continue;
  const have=counts[bond]||0;if(have+1!==bondSize(bond))continue;
  // Never break another bond to finish this one; drop the weakest outsider.
  const outsiders=team.filter(card=>{const own=heroBond(card.id);return own!==bond&&!(own&&(counts[own]||0)>=2);});
  if(!outsiders.length)continue;
  outsiders.sort((a,b)=>effective(a)-effective(b));
  const weakest=outsiders[0];
  if((powerOf?.(offerId)??0)+12<effective(weakest)&&difficulty!=='hard')continue;
  return {type:'replace',offerId,outId:weakest.id};
 }
 const bonded=team.filter(card=>{const bond=heroBond(card.id);return bond&&(counts[bond]||0)>=bondSize(bond)&&clampStars(card.stars)<SERIES_MAX_STARS;}).sort((a,b)=>effective(b)-effective(a));
 if(bonded.length)return {type:'strengthen',heroId:bonded[0].id};
 return defaultSeriesChoice(team);
}

export function validateSeriesChoice(choice,team,offers){
 if(!choice||typeof choice!=='object')return false;
 if(choice.type==='strengthen'){
  const hero=team.find(card=>card.id===choice.heroId);
  return !!hero&&clampStars(hero.stars)<SERIES_MAX_STARS;
 }
 if(choice.type==='replace')return offers.includes(choice.offerId)&&team.some(card=>card.id===choice.outId);
 return false;
}
