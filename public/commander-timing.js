// "Right moment" rule for normal commander abilities. The server decides with
// this function; the arena uses the same one only to light up the button.
import {isHeroSpecialTurn} from './hero-action-clock.js';
export const COMMANDER_TIMING_BONUS=Object.freeze({attack:.25,defense:1,magic:1,support:.25});
export const COMMANDER_FINISH_HP=.35;
export const COMMANDER_RESCUE_HP=.35;
// Every normal ability has two styles; the player picks one with the commander.
export const COMMANDER_NORMAL_STYLES=Object.freeze({
 attack:[{tr:'Güçlü Darbe',en:'Power Strike',trText:'Hasar tüm rakiplere bölünür.',enText:'Damage is split among all enemies.'},{tr:'Keskin Vuruş',en:'Precise Strike',trText:'Tek vuruş: canı en az kalan rakibe.',enText:'One hit on the weakest enemy.'}],
 defense:[{tr:'Koruyucu Kalkan',en:'Protective Shield',trText:'Kalkan tüm takıma paylaşılır.',enText:'The shield is shared by the team.'},{tr:'Kale Duvarı',en:'Bulwark',trText:'Kalkan, canı en az kalan kahramana verilir.',enText:'The shield goes to your weakest hero.'}],
 magic:[{tr:'Sersemletme',en:'Stun',trText:'Az hasar verir, hedef bir eylem kaçırır.',enText:'Light damage; the target misses an action.'},{tr:'Arkane Patlama',en:'Arcane Blast',trText:'Yüksek hasar verir, sersemletmez.',enText:'Heavy damage without a stun.'}],
 support:[{tr:'Şifa Dokunuşu',en:'Healing Touch',trText:'Tüm takımı iyileştirir, en yaralıyı daha çok.',enText:'Heals everyone, the weakest hero most.'},{tr:'Can Suyu',en:'Lifeline',trText:'Yalnızca en yaralıyı güçlü iyileştirir.',enText:'One strong heal on the weakest hero.'}]
});
export const commanderNormalStyle=profile=>profile?.normalStyle===1?1:0;
export const commanderNormalName=(commanderId,style=0,english=false)=>COMMANDER_NORMAL_STYLES[commanderId]?.[style===1?1:0]?.[english?'en':'tr']||'';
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
