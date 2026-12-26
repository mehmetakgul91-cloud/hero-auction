// "Right moment" rule for normal commander abilities. The server decides with
// this function; the arena uses the same one only to light up the button.
import {isHeroSpecialTurn} from './hero-action-clock.js';
export const COMMANDER_TIMING_BONUS=Object.freeze({attack:.25,defense:1,magic:1,support:.25});
// The fight really stops while a commander stands on the field (once per side).
export const COMMANDER_ENTRANCE_MS=2200;
export const COMMANDER_FINISH_HP=.35;
export const COMMANDER_RESCUE_HP=.35;
// Every commander has three normal abilities. Each one is made for a certain
// team: `own` roles of the caster and `foe` roles of the rival strengthen it.
// Roles are counted over the whole starting team, so casualties change nothing.
export const COMMANDER_NORMAL_STYLES=Object.freeze({
 attack:[
  {tr:'Güçlü Darbe',en:'Power Strike',trText:'Hasar tüm rakiplere bölünür.',enText:'Damage is split among all enemies.',own:['fighter'],foe:['energy','support']},
  {tr:'Keskin Vuruş',en:'Precise Strike',trText:'Canı en az kalan rakibe tek güçlü vuruş.',enText:'One strong hit on the weakest enemy.',own:['assassin'],foe:['assassin','fighter']},
  {tr:'Zırh Kıran',en:'Armor Breaker',trText:'En sağlam rakibe vurur, savunmasını savaş boyunca düşürür.',enText:'Hits the sturdiest enemy and lowers its defense for the battle.',own:['fighter','assassin'],foe:['tank']}],
 defense:[
  {tr:'Koruyucu Kalkan',en:'Protective Shield',trText:'Kalkan tüm takıma paylaşılır.',enText:'The shield is shared by the team.',own:['energy','support'],foe:['energy']},
  {tr:'Kale Duvarı',en:'Bulwark',trText:'Canı en az kalan kahramana tek büyük kalkan.',enText:'One big shield on your weakest hero.',own:['tank'],foe:['assassin']},
  {tr:'Dikenli Kalkan',en:'Thorn Shield',trText:'Takıma daha küçük kalkan; vuran rakip hasar alır.',enText:'A smaller team shield that hurts whoever strikes it.',own:['tank','fighter'],foe:['fighter','assassin']}],
 magic:[
  {tr:'Sersemletme',en:'Stun',trText:'Az hasar; hedef bir eylem kaçırır.',enText:'Light damage; the target misses an action.',own:['fighter'],foe:['support','tank']},
  {tr:'Arkane Patlama',en:'Arcane Blast',trText:'Yüksek hasar verir, sersemletmez.',enText:'Heavy damage without a stun.',own:['energy'],foe:['fighter','assassin']},
  {tr:'Mana Hırsızı',en:'Mana Thief',trText:'Az hasar; rakip komutandan enerji çalar, ultisini geciktirir.',enText:'Light damage; steals rival commander energy and delays the ultimate.',own:['tank','support'],foe:['energy']}],
 support:[
  {tr:'Şifa Dokunuşu',en:'Healing Touch',trText:'Tüm takımı iyileştirir, en yaralıyı daha çok.',enText:'Heals everyone, the weakest hero most.',own:['fighter','energy'],foe:['energy']},
  {tr:'Can Suyu',en:'Lifeline',trText:'Yalnızca en yaralıya çok güçlü şifa.',enText:'One very strong heal on the weakest hero.',own:['tank'],foe:['assassin','fighter']},
  {tr:'Rüzgâr Duası',en:'Wind Prayer',trText:'Küçük şifa; en güçlü saldırganın hızlanır ve sonraki vuruşu +%20 olur.',enText:'A small heal; your strongest attacker speeds up and hits 20% harder once.',own:['assassin','energy'],foe:['tank','support']}]
});
export const COMMANDER_MATCH=Object.freeze({base:.85,own:.05,foe:.08,foeSingle:.12,max:1.3});
// undefined = a historical profile or fixture without styles: no team factor.
export const commanderNormalStyle=profile=>[1,2].includes(profile?.normalStyle)?profile.normalStyle:0;
export const commanderNormalName=(commanderId,style=0,english=false)=>COMMANDER_NORMAL_STYLES[commanderId]?.[style]?.[english?'en':'tr']||'';
export function commanderStyleMatch(commanderId,style,ownTeam=[],foeTeam=[]){
 const rule=COMMANDER_NORMAL_STYLES[commanderId]?.[style];if(!rule)throw Error('Invalid commander style');
 const count=(team,roles)=>team.filter(hero=>roles.includes(hero.role)).length,own=count(ownTeam,rule.own),foe=count(foeTeam,rule.foe);
 const factor=Math.min(COMMANDER_MATCH.max,COMMANDER_MATCH.base+own*COMMANDER_MATCH.own+foe*(rule.foe.length>1?COMMANDER_MATCH.foe:COMMANDER_MATCH.foeSingle));
 return {own,foe,factor:Math.round(factor*100)/100};
}
export const commanderTeamFactor=(profile,teams,side)=>Number.isInteger(profile?.normalStyle)?commanderStyleMatch(profile.commanderId,profile.normalStyle,teams[side],teams[1-side]).factor:1;
const ROLE_WORDS=Object.freeze({tank:['tank','tanks'],fighter:['savaşçı','fighters'],assassin:['suikastçı','assassins'],energy:['büyücü','mages'],support:['destek','supports']});
// States the rule only; it never judges the rosters of the current match.
export function commanderStyleRule(commanderId,style,{english=false}={}){
 const rule=COMMANDER_NORMAL_STYLES[commanderId][style],words=roles=>roles.map(role=>ROLE_WORDS[role][english?1:0]).join(english?' or ':' veya ');
 return english?`Stronger with more ${words(rule.own)} on your team and ${words(rule.foe)} on the rival team.`:`Sende ${words(rule.own)}, rakipte ${words(rule.foe)} arttıkça güçlenir.`;
}
// Used by hard bots only. The best fit first; equal fits keep the menu order.
export function recommendedCommanderStyle(commanderId,ownTeam,foeTeam){
 const factors=COMMANDER_NORMAL_STYLES[commanderId].map((_,style)=>commanderStyleMatch(commanderId,style,ownTeam,foeTeam).factor);
 return factors.indexOf(Math.max(...factors));
}
const willUseSpecial=(unit,round)=>unit.hp>0&&!(unit.lastActionRound>=round)&&!(unit.canActFromRound>round)&&unit.commanderStunNextAction!==true&&isHeroSpecialTurn(unit,round);
export function commanderTimingReady({commanderId,teams,side,round,targetId}){
 const own=teams?.[side]?.filter(u=>u.hp>0)||[],foes=teams?.[1-side]?.filter(u=>u.hp>0)||[];
 if(!Number.isInteger(round)||!own.length||!foes.length)return false;
 if(commanderId==='attack')return foes.some(u=>u.hp/u.maxHp<COMMANDER_FINISH_HP);
 if(commanderId==='support')return own.some(u=>u.hp/u.maxHp<COMMANDER_RESCUE_HP);
 if(commanderId==='defense')return foes.some(u=>willUseSpecial(u,round));
 if(commanderId==='magic')return foes.some(u=>(targetId===undefined||u.id===targetId)&&willUseSpecial(u,round));
 return false;
}
export function commanderTimingText(commanderId,{english=false}={}){
 const n=Math.round((COMMANDER_TIMING_BONUS[commanderId]||0)*100),finish=COMMANDER_FINISH_HP*100,rescue=COMMANDER_RESCUE_HP*100;
 return (english?{attack:`Right moment: +${n}% while an enemy is below ${finish}% health.`,defense:`Right moment: +${n}% while an enemy is about to use a special skill.`,magic:`Right moment: +${n}% damage when the target is about to use its special skill.`,support:`Right moment: +${n}% while an ally is below ${rescue}% health.`}
 :{attack:`Doğru an: Bir rakibin canı %${finish}’in altındayken etki +%${n}.`,defense:`Doğru an: Bir rakip özel yeteneğe hazırlanırken etki +%${n}.`,magic:`Doğru an: Hedef özel yeteneğe hazırlanıyorsa hasar +%${n}.`,support:`Doğru an: Bir müttefikin canı %${rescue}’in altındayken etki +%${n}.`})[commanderId]||'';
}
