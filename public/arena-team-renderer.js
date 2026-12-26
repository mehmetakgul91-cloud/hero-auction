import {mountArenaSilhouette} from './arena-silhouettes.js';
import {arcaneSurgePresentation} from './arcane-surge-presentation.js';
import {heroHealthMeter} from './hero-health-meter.js';
import {applyHeroRarity} from './hero-rarity.js';
import {clampStars,SERIES_STAR_BONUS} from './series-rules.js';
// Shield is always taken from the server snapshot, never inferred from damage text.
// Uncapped shields use HP as a visual reference, not as a gameplay maximum.
export function arenaShieldMeter(unit){
 const current=Number.isFinite(Number(unit.shield))?Math.max(0,Number(unit.shield)):0;
 const capped=Number.isFinite(unit.shieldCap)&&unit.shieldCap>=0;
 const reference=capped?unit.shieldCap:Math.max(1,Number.isFinite(Number(unit.maxHp))?Number(unit.maxHp):0,current);
 return {current,reference,percent:reference>0?Math.min(100,100*current/reference):0,
  label:unit.shieldKnown===false?'Kalkan bilgisi bekleniyor':'Kalkan '+current+(capped?' / '+reference:' · ölçek: '+reference+' can')};
}
export function arenaStarDescription(stars,english=false){
 const count=clampStars(stars),percent=Math.round(SERIES_STAR_BONUS*100*count);
 if(!count)return '';
 return english?count+(count===1?' star':' stars')+' · +'+percent+'% all stats':count+' yıldız · tüm değerler +%'+percent;
}
// Keep decoded portraits and running animations alive between server snapshots.
// Each team owns its cards: the same hero ID can exist on both sides.
export function createArenaTeamRenderer({document,loadArt,onDefeated=()=>{}}){
 let teams=new WeakMap();
 function update(parent,units,{side,rows,laneRows,fittedRows,flash,roleNames,round}){
  let cards=teams.get(parent);
  if(!cards){cards=new Map();teams.set(parent,cards);parent.replaceChildren();}
  const ids=new Set(units.map(unit=>unit.id));
  for(const [id,entry] of cards)if(!ids.has(id)){entry.card.remove();cards.delete(id);}
  parent.style.setProperty('--arena-row-count',String(rows));
  const laneIndices={front:0,back:0};
  units.forEach((unit,index)=>{
   let entry=cards.get(unit.id);
   if(entry&&entry.name!==unit.name){entry.card.remove();cards.delete(unit.id);entry=null;}
   if(!entry){
    const card=document.createElement('article');card.dataset.heroId=unit.id;card.className='hero arena-hero';
    const portrait=document.createElement('div');portrait.className='arena-portrait';portrait.setAttribute('role','img');
    const fallback=document.createElement('span');fallback.className='portrait-fallback';fallback.textContent=unit.name.slice(0,1);portrait.append(fallback);
    const label=document.createElement('span');label.className='arena-hero-label';label.textContent=unit.name;
    const bar=document.createElement('div');bar.className='hp';const fill=document.createElement('span');bar.append(fill);
    const shieldBar=document.createElement('div');shieldBar.className='arena-shield';shieldBar.setAttribute('role','meter');shieldBar.setAttribute('aria-valuemin','0');
    const shieldFill=document.createElement('span');shieldBar.append(shieldFill);
    const stunBadge=document.createElement('span');stunBadge.className='arena-stun-status';stunBadge.hidden=true;
    const lastStandBadge=document.createElement('span');lastStandBadge.className='arena-last-stand-status';lastStandBadge.hidden=true;
    const huntBadge=document.createElement('span');huntBadge.className='arena-hunt-status';huntBadge.hidden=true;
    const surgeBadge=document.createElement('span');surgeBadge.className='arena-surge-status';surgeBadge.hidden=true;
    const starBadge=document.createElement('span');starBadge.className='arena-star-badge';starBadge.hidden=true;starBadge.setAttribute('role','img');
    card.append(portrait,label,bar,shieldBar,stunBadge,lastStandBadge,huntBadge,surgeBadge,starBadge);parent.append(card);
    entry={card,portrait,bar,fill,shieldBar,shieldFill,stunBadge,lastStandBadge,huntBadge,surgeBadge,starBadge,name:unit.name,hp:unit.hp};cards.set(unit.id,entry);
    mountArenaSilhouette({document,unit,card,portrait,fallback,side}).then(loaded=>loaded?null:loadArt(unit)).then(url=>{
     if(!url||!portrait.isConnected)return;
     const image=document.createElement('img');image.className='arena-portrait-image';image.alt=unit.name;image.decoding='async';
     image.onload=()=>{if(!portrait.isConnected)return;image.classList.toggle('hero-portrait-wide',image.naturalWidth>image.naturalHeight);fallback.remove();portrait.append(image);};
     image.src=url;
    }).catch(()=>{});
   }
   const {card,portrait,bar,fill,shieldBar,shieldFill,stunBadge,lastStandBadge,huntBadge,surgeBadge,starBadge}=entry,lane=unit.lane==='front'?'front':'back',laneIndex=laneIndices[lane]++;
   if(parent.children[index]!==card)parent.insertBefore(card,parent.children[index]||null);
   card.classList.toggle('frontline',lane==='front');card.classList.toggle('backline',lane==='back');card.classList.toggle('dead',unit.hp<=0);
   card.classList.toggle('cast',flash?.action!=='stun-skip'&&flash?.actorId===unit.id);card.classList.toggle('hit',flash?.action!=='stun-skip'&&flash?.targetId===unit.id);
   card.dataset.lane=lane;card.dataset.role=unit.role||'';
   card.style.gridColumn=lane==='front'?(side?'1':'2'):(side?'2':'1');card.style.gridRow=String(laneRows[lane][laneIndex]);card.style.setProperty('--arena-fitted-row',String(fittedRows[lane][laneIndex]));
   const rarityLabel=applyHeroRarity(document,portrait,unit);
   card.title=unit.name+' · '+rarityLabel+' · '+roleNames[unit.role]+(unit.hp<=0?(document.documentElement?.lang==='en'?' · Defeated':' · Yenildi'):'')+' · Can '+unit.hp+'/'+unit.maxHp;
   const starText=arenaStarDescription(unit.stars,document.documentElement?.lang==='en');
   portrait.setAttribute('aria-label',unit.name+' · '+rarityLabel+' · '+roleNames[unit.role]+(starText?' · '+starText:'')+(unit.hp<=0?(document.documentElement?.lang==='en'?' · Defeated':' · Yenildi'):''));bar.setAttribute('aria-label','Can '+unit.hp+' / '+unit.maxHp);
   // Series stars (won between battles) sit above the hero's head, for both sides.
   const stars=clampStars(unit.stars),starDescription=starText;
   starBadge.hidden=!stars;card.classList.toggle('starred',stars>0);
   if(stars){card.dataset.stars=String(stars);starBadge.dataset.stars=String(stars);starBadge.textContent='★'.repeat(stars);starBadge.title=starDescription;starBadge.setAttribute('aria-label',starDescription);card.title+=' · '+starDescription;}
   else{delete card.dataset.stars;delete starBadge.dataset.stars;starBadge.textContent='';}
   const health=heroHealthMeter(unit);
   fill.style.width=health.percent+'%';bar.style.setProperty('--hp-trail',health.percent+'%');bar.classList.toggle('low-health',health.low);
   const shield=arenaShieldMeter(unit);
   shieldFill.style.width=(unit.shieldKnown===false?0:shield.percent)+'%';shieldBar.title=shield.label;
   shieldBar.setAttribute('aria-label',unit.name+' · Kalkan');
   if(unit.shieldKnown===false)shieldBar.removeAttribute('aria-valuenow');else shieldBar.setAttribute('aria-valuenow',String(shield.current));
   shieldBar.setAttribute('aria-valuemax',String(Math.max(shield.current,shield.reference,1)));shieldBar.setAttribute('aria-valuetext',shield.label);
   card.title+=' · '+shield.label;
   const passiveSilenced=unit.commanderStunVersion===2&&[unit.commanderStunBlockedRound,unit.commanderStunConsumedRound].some(blocked=>Number.isInteger(blocked)&&Number(round)===blocked);
   const stunned=unit.hp>0&&(unit.commanderStunNextAction===true||unit.commanderStunNextAttack===true||passiveSilenced),english=document.documentElement?.lang==='en';
   stunBadge.hidden=!stunned;stunBadge.textContent=english?'✦ STUN':'✦ SERSEM';
   const stunDescription=unit.commanderStunVersion===2?(unit.commanderStunNextAction===true?(english?'Stunned: next action skipped, including healing and shields; self-triggered passives blocked in that round. Special-skill counter does not advance.':'Sersemledi: şifa ve kalkan dahil sonraki eylem atlanır; o tur kendi tetiklediği pasifler engellenir. Özel beceri sayacı ilerlemez.'):(english?'Stunned: self-triggered passives blocked through the end of this round. Special-skill counter did not advance.':'Sersemledi: bu tur sonuna kadar kendi tetiklediği pasifler engellenir. Özel beceri sayacı ilerlemedi.')):unit.commanderStunNextAction===true?(english?'Stunned: next action skipped, including healing and shields':'Sersemledi: şifa ve kalkan dahil sonraki eylem atlanır'):(english?'Stunned: next attack skipped':'Sersemledi: sonraki saldırı atlanır');
   stunBadge.title=stunDescription;stunBadge.setAttribute('aria-label',stunDescription);
   if(stunned)card.title+=' · '+stunDescription;
   const immortal=unit.hp>0&&Number.isInteger(unit.lastStandTriggeredRound)&&unit.lastStandTriggeredRound>=1&&Number.isInteger(unit.lastStandImmortalUntilRound)&&[1,2].includes(unit.lastStandImmortalUntilRound-unit.lastStandTriggeredRound);
   const armed=unit.hp>0&&unit.lastStandReady===true;
   lastStandBadge.hidden=!immortal&&!armed;lastStandBadge.dataset.state=immortal?'active':'armed';
   lastStandBadge.textContent=immortal?(english?'✦ IMMORTAL':'✦ ÖLÜMSÜZ'):(english?'✦ BASTION':'✦ SON KALE');
   const lastStandDescription=immortal?(english?'Last Bastion: health cannot fall below 1 through round '+unit.lastStandImmortalUntilRound:'Son Kale: '+unit.lastStandImmortalUntilRound+'. tur sonuna kadar can 1’in altına düşmez'):(english?'Last Bastion armed: waiting for the first lethal hit':'Son Kale hazır: ilk ölümcül darbeyi bekliyor');
   lastStandBadge.title=lastStandDescription;lastStandBadge.setAttribute('aria-label',lastStandDescription);
   if(immortal||armed)card.title+=' · '+lastStandDescription;
   const huntReady=unit.hp>0&&unit.commanderHuntNextAttack===true;
   huntBadge.hidden=!huntReady;huntBadge.textContent=english?'⚔ +20% ATK':'⚔ +%20 SAL';
   const huntDescription=english?'Hunt Order: +20% attack for the next attack only':'Av Emri: sonraki tek saldırı için +%20 saldırı';
   huntBadge.title=huntDescription;huntBadge.setAttribute('aria-label',huntDescription);
   if(huntReady)card.title+=' · '+huntDescription;
   const surge=arcaneSurgePresentation(unit,{round,english});
   surgeBadge.hidden=!surge;card.classList.toggle('arcane-surge-active',!!surge&&!surge.pending);
   if(surge){surgeBadge.textContent=surge.text;surgeBadge.dataset.state=surge.pending?'pending':'active';surgeBadge.title=surge.description;surgeBadge.setAttribute('aria-label',surge.description);card.title+=' · '+surge.description;}
   if(entry.hp>0&&unit.hp<=0)onDefeated(card);
   entry.hp=unit.hp;
  });
 }
 return {update,reset(){teams=new WeakMap();}};
}
