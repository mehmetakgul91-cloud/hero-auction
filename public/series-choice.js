// Between-battle choice of a best-of-N series: replace one hero with an offer,
// or give one hero a star. The server owns offers, timers and results.
import {heroSpriteProfile} from "./hero-melee-sprites.js";
import {heroPortraitSource,heroRarity,heroRarityLabel} from './hero-rarity.js';
import {starMultiplier,clampStars,SERIES_CHOICE_MS,SERIES_MAX_STARS,SERIES_STAR_BONUS} from './series-rules.js';
import {TEAM_BONDS,BOND_IDS,MAX_BOND_COUNT,bondName,heroBond,countBonds,bondTier,bondCountLabel,bondPercent} from './team-bonds.js';

export const battleRoundOf=key=>{const match=/:r(\d{1,2})$/.exec(String(key||''));return match?Number(match[1]):1;};
export const seriesMatchKeyOf=key=>String(key||'').replace(/:r\d{1,2}$/,'');

const roleNames={tr:{tank:'Tank',fighter:'Savaşçı',assassin:'Suikastçı',energy:'Büyücü',support:'Şifacı'},en:{tank:'Tank',fighter:'Fighter',assassin:'Assassin',energy:'Mage',support:'Healer'}};
const stars=n=>'★'.repeat(n)+'☆'.repeat(Math.max(0,SERIES_MAX_STARS-n));

export function seriesScoreText(series,seat,names,english=false){
 const own=names?.[seat]||(english?'You':'Sen'),rival=names?.[1-seat]||(english?'Rival':'Rakip');
 return own+' '+(series.wins?.[seat]||0)+' - '+(series.wins?.[1-seat]||0)+' '+rival;
}

export function bondLabel(bond,english=false){
 if(!bond)return '';
 const info=TEAM_BONDS[bond.bond],name=bondName(bond.bond,english?'en':'tr');
 if(bond.count>bond.size)return (info?.icon||'')+' '+name+(english?' grows to ':' güçlenir: ')+bondPercent(bond.bond,bond.count,english?'en':'tr');
 return (info?.icon||'')+' '+name+' '+bond.count+'/'+bond.size+(bond.completes?(english?' completes':' tamamlar'):'');
}

// The bond a hero belongs to, or null. Team cards carry their roster ID.
export const seriesHeroBond=hero=>heroBond(hero?.id)||null;

// Current bonds of a team, strongest first, for the summary row.
export function teamBondList(team=[]){
 const counts=countBonds(team);
 return BOND_IDS.filter(id=>counts[id]).map(id=>({id,count:counts[id],size:TEAM_BONDS[id].size,tier:bondTier(id,counts[id])}))
  .sort((a,b)=>b.tier-a.tier||b.count-a.count||BOND_IDS.indexOf(a.id)-BOND_IDS.indexOf(b.id));
}

// How the team's bonds move when `offer` comes in and `outId` leaves.
export function swapBondChanges(team=[],offer,outId){
 const before=countBonds(team),after=countBonds([...team.filter(hero=>hero.id!==outId),offer].filter(Boolean));
 // Each hero up to a whole team of five changes a bond's bonus.
 const shown=(id,n)=>Math.min(n||0,MAX_BOND_COUNT);
 return BOND_IDS.filter(id=>shown(id,before[id])!==shown(id,after[id])).map(id=>{
  const from=before[id]||0,to=after[id]||0;
  return {id,from,to,size:TEAM_BONDS[id].size,tierFrom:bondTier(id,from),tierTo:bondTier(id,to)};
 }).sort((a,b)=>(b.to>b.from)-(a.to>a.from));
}

export function swapBondText(changes,english=false){
 if(!changes.length)return english?'Bonds stay the same':'Bağlar değişmez';
 const lang=english?'en':'tr';
 return changes.map(({id,from,to,size,tierFrom,tierTo})=>{
  const b=TEAM_BONDS[id],name=b.icon+' '+bondName(id,lang),head=name+' '+to+'/'+size;
  if(to>from){
   if(tierFrom===2)return name+(english?' stronger: ':' güçlenir: ')+bondPercent(id,to,lang);
   if(tierTo===2&&tierFrom<2)return head+(english?' complete':' tamamlanır');
   if(tierTo===1&&tierFrom===0)return head+(english?' small bonus':' küçük bonus');
   return head;
  }
  if(tierTo===2)return name+(english?' weaker: ':' zayıflar: ')+bondPercent(id,to,lang);
  if(tierTo<tierFrom)return head+(tierTo===0?(english?', bonus lost':', bonus gider'):(english?', full bonus lost':', tam bonus gider'));
  return head;
 }).join(' · ');
}


// Same base (pre-formation, pre-bonds) as fighterFromCard. Compare both
// tiers against power, never add 20% to already-boosted combat values.
export function starComparison(hero){
 const power=Number(hero.power),tier=clampStars(hero.stars);
 if(!Number.isFinite(power)||power<=0||tier>=SERIES_MAX_STARS)return null;
 const at=n=>[2,1,1].map(factor=>Math.round(power*factor*starMultiplier(n)));
 return {before:at(tier),after:at(tier+1)};
}

export function mountSeriesChoice({root,code,token,completedKey,scene=null,play=()=>{},onLeave,english=false,fetcher=fetch,navigate,onDone,now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}){
 const doc=root.ownerDocument,pick=(tr,en)=>english?en:tr,lang=english?'en':'tr';
 const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const completedRound=battleRoundOf(completedKey),bonus=Math.round(SERIES_STAR_BONUS*100);
 function offerBondText(team,offer){
  const id=seriesHeroBond(offer);
  if(!id)return offer.bond?bondLabel(offer.bond,english):pick('Bağı yok','No bond');
  const have=countBonds(team)[id]||0,size=TEAM_BONDS[id].size,next=Math.min(size,have+1),b=TEAM_BONDS[id],name=b.icon+' '+bondName(id,lang);
  if(have>=MAX_BOND_COUNT)return name+pick(' · bağ en güçlü halinde',' · bond already at its strongest');
  if(have>=size)return name+pick(' güçlenir: ',' grows to ')+bondPercent(id,have+1,lang);
  return name+' '+next+'/'+size+(bondTier(id,next)>bondTier(id,have)?(next===size?pick(' tamamlar',' completes'):pick(' küçük bonus',' small bonus')):'');
 }
 const btn=(name,cls,onclick)=>{const b=el('button',name,cls);b.type='button';b.onclick=onclick;return b;};
 const panel=el('section',undefined,'series-choice');panel.setAttribute('aria-labelledby','series-choice-title');
 const head=el('div',undefined,'series-head');
 const score=el('div',undefined,'series-score'),timeLeft=el('span','','series-time-left');
 const title=el('h2',pick('Savaş sonucu işleniyor…','Recording the battle…'),'series-title');title.id='series-choice-title';
 const finalCountdown=el('div',undefined,'series-final-countdown');finalCountdown.hidden=true;
 finalCountdown.setAttribute('role','timer');finalCountdown.setAttribute('aria-live','off');
 finalCountdown.append(el('small',pick('Son saniyeler','Final seconds')),el('strong',''));
 const field=el('div',undefined,'series-field'),drawer=el('div',undefined,'series-drawer');
 const tabs=el('div',undefined,'series-tabs'),list=el('div',undefined,'series-list');
 const confirm=btn('','primary series-confirm',submit),status=el('p','','series-status');
 status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 const bonds=el('div',undefined,'series-bonds');
 const info=btn(pick('Özet','Stats'),'round-info',()=>{report.hidden=!report.hidden;drawer.inert=field.inert=!report.hidden;info.textContent=report.hidden?pick('Özet','Stats'):pick('Kapat','Close');info.setAttribute('aria-expanded',String(!report.hidden));});
 const report=el('section',undefined,'round-report');report.hidden=true;
 report.append(bonds);
 report.append(el('p',pick('Süre biterse yıldız alabilecek en güçlü kahramana otomatik yıldız verilir.','On timeout your strongest eligible hero receives a star.')));
 if(onLeave)report.append(btn(pick('Maçtan ayrıl','Leave match'),'round-leave',onLeave));
 const stats=doc.querySelector?.('#battle-summary .battle-hero-stats');
 if(stats)report.append(stats.cloneNode(true));
 head.append(info,score,timeLeft);
 drawer.append(tabs,list,confirm,status);
 panel.append(head,title,field,drawer,report,finalCountdown);
 root.append(panel);
 let data=null,mode=scene?'replace':null,offerId=null,outId=null,heroId=null,busy=false,disposed=false,pollTimer=null,tickTimer=null,finished=false;
 let version=0,lastView='',acknowledged=null,departure=null;
 const roleOf=hero=>roleNames[lang][hero.role]||hero.role||'';
 const replaceTab=tab('replace','⇄',pick('Değiştir','Replace')),strengthenTab=tab('strengthen','★',pick('Güçlendir','Strengthen'));
 function tab(id,icon,text){
  const button=btn(undefined,'series-tab',()=>{
   if(busy||data?.series.chosen)return;
   mode=id;offerId=outId=heroId=null;render();play('cast');
  });
  button.setAttribute('data-mode',id);button.setAttribute('role','radio');
  button.append(el('span',icon),el('strong',text));tabs.append(button);return button;
 }
 tabs.setAttribute('role','radiogroup');tabs.setAttribute('aria-label',pick('Bu tur ne yapacaksın?','Choose your action'));
 function badge(hero,cls='series-rarity'){
  const rarity=heroRarity(hero),chip=el('span',heroRarityLabel(rarity,lang),cls);
  chip.setAttribute('data-rarity',rarity);
  return chip;
 }
 function lineage(hero){
  const id=seriesHeroBond(hero)||hero.bond?.bond,bond=TEAM_BONDS[id];
  if(!bond)return el('span',pick('Bağı yok','No bond'),'series-lineage');
  const chip=el('span',undefined,'series-lineage'),icon=el('span',bond.icon);
  icon.setAttribute('aria-hidden','true');
  chip.setAttribute('data-bond',id);chip.setAttribute('style','--lineage:'+bond.color);
  chip.append(icon,el('span',bondName(id,lang)));
  return chip;
 }
 function portrait(hero){
  const img=el('img'),src=heroPortraitSource(hero);
  img.alt='';if(src)img.src=src;else img.hidden=true;
  return img;
 }
 function card(hero,cls,action){
  const card=action?btn(undefined,cls,action):el('div',undefined,cls);
  card.append(portrait(hero),el('strong',hero.name));
  // Offers already have the projected bond under the portrait. Keep both
  // identities visible after choosing, even when the team totals don't change.
  if(action)card.append(badge(hero));
  else{
   const meta=el('span',undefined,'series-card-meta');
   meta.append(badge(hero),lineage(hero));card.append(meta);
  }
  return card;
 }
 function renderField(team,offer,chosen){
  field.replaceChildren();bonds.replaceChildren(el('strong',pick('Bağların','Your bonds')));
  for(const item of teamBondList(team)){
   const b=TEAM_BONDS[item.id],chip=el('span',b.icon+' '+bondName(item.id,lang)+' '+bondCountLabel(item.id,item.count,lang),'series-bond');
   chip.setAttribute('data-bond',item.id);chip.setAttribute('data-tier',String(item.tier));bonds.append(chip);
  }
  const picking=mode==='strengthen'||!!offer;
  field.setAttribute('data-selecting',String(!!(heroId||outId)));
  for(const [i,hero] of team.entries()){
   const full=mode==='strengthen'&&hero.stars>=SERIES_MAX_STARS;
   const selected=(heroId||outId)===hero.id;
   const row=btn(undefined,picking?'series-hero':'series-member',()=>{
    if(!picking||busy||chosen||full)return;
    if(offer)outId=hero.id;else heroId=hero.id;
    render();field.children[i]?.focus?.({preventScroll:true});play('light');
   });
   row.disabled=!picking||busy||!!chosen||full;
   row.setAttribute('aria-pressed',String(selected));row.setAttribute('data-key',hero.id);
   const sprite=el('span',undefined,'series-sprite'),src=heroSpriteProfile(hero)?.src;
   if(src)sprite.style.backgroundImage='url("'+src+'")';else sprite.append(portrait(hero));
   const count=clampStars(hero.stars)+(chosen?.heroId===hero.id?1:0);
   const mark=el('span','★'.repeat(Math.min(count,SERIES_MAX_STARS))+(selected&&!chosen?' ✓':''),'series-mark');
   row.append(sprite,mark,el('strong',hero.name),badge(hero,picking?'series-rarity':'member-rarity'),lineage(hero));
   const detail=offer?swapBondText(swapBondChanges(team,offer,hero.id),english):roleOf(hero)+(full?pick(' · En üst',' · Max'):'');
   row.title=detail;row.append(el('small',detail,'series-hero-detail'));
   field.append(row);
  }
 }
 function replace(team,offers,offer){
  const out=team.find(hero=>hero.id===outId);
  confirm.textContent=pick('Değişimi onayla','Confirm the swap');confirm.disabled=busy||!offer||!out;
  if(!offer){
   list.append(el('h3',pick('Takıma kimi alacaksın?','Who joins your team?')));
   const cards=el('div',undefined,'series-offers');
   for(const hero of offers){
    const row=card(hero,'series-hero',()=>{if(busy)return;offerId=hero.id;render();field.children[0]?.focus?.({preventScroll:true});play('cast');});
    row.disabled=busy;
    row.append(el('small',offerBondText(team,hero),'offer-bond'));row.title=roleOf(hero);cards.append(row);
   }
   list.append(cards,el('p',offers.length?pick('Bir aday seç','Select an offer'):pick('Aday yok. Güçlendir’i seç.','No offers. Choose Strengthen.')));
   return;
  }
  const grid=el('div',undefined,'series-compare');
  const incoming=card(offer,'series-picked-main');
  const caption=el('small',pick('Takıma girecek','Coming in'));
  incoming.replaceChildren(incoming.children[0],caption,...Array.from(incoming.children).slice(1));
  const departing=out?card(out,'series-out'):el('div',pick('Sahadan seç','Pick on field'),'series-out');
  departing.replaceChildren(el('small',pick('Giden','Leaving')),...(out?Array.from(departing.children):[el('strong','?')]));
  grid.append(departing,el('b','→'),incoming);
  list.append(grid,el('p',out?pick(out.name+' çıkar, '+offer.name+' girer.',out.name+' leaves, '+offer.name+' joins.'):pick(offer.name+' kimin yerine geçsin?','Who does '+offer.name+' replace?')));
  if(out)list.append(el('small',swapBondText(swapBondChanges(team,offer,out.id),english),'change-bonds'));
  list.append(btn(pick('↶ Başkasını seç','↶ Pick another'),'series-back',()=>{if(!busy){offerId=outId=null;render();}}));
 }
 function strengthen(team){
  const hero=team.find(item=>item.id===heroId);
  confirm.textContent=pick('Yıldızı ver','Give the star');confirm.disabled=busy||!hero;
  if(!hero){
   list.append(el('strong','★','round-star'),el('h3',pick('Yıldızı kime vereceksin?','Who gets a star?')),
     el('p',pick('Sahadan bir kahraman seç. En fazla '+SERIES_MAX_STARS+' yıldız.','Pick a hero on the field. Max '+SERIES_MAX_STARS+' stars.')));
   return;
  }
  const heroCard=el('div',undefined,'star-card'),name=el('div');
  name.append(el('strong',hero.name),badge(hero,'member-rarity'),el('small',roleOf(hero)));
  heroCard.append(portrait(hero),name,el('b','★'.repeat(clampStars(hero.stars)+1),'round-star'));
  list.append(heroCard);
  const comparison=starComparison(hero);
  if(comparison){
   const table=el('div',undefined,'star-stats');
   [pick('Can','HP'),pick('Saldırı','Attack'),pick('Savunma','Defense')].forEach((label,i)=>{
    table.append(el('span',label),el('b',String(comparison.before[i])),el('small','→'),el('strong',String(comparison.after[i])));
   });
   list.append(table);
  }
  list.append(el('p',pick('1 yıldız · Temel değerler +%'+bonus,'1 star · Base stats +'+bonus+'%'),'star-note'));
  list.append(el('small',pick(hero.name+' '+stars((hero.stars||0)+1)+' olur',hero.name+' becomes '+stars((hero.stars||0)+1)),'series-hero-detail'));
 }
 function saved(team,chosen,s){
  const star=chosen.type==='strengthen',hero=star?team.find(h=>h.id===chosen.heroId):s.offers?.find(h=>h.id===chosen.offerId);
  list.append(el('strong',star?'★':'⇄','round-star'),el('h3',hero?.name||pick('Seçimin kaydedildi','Choice saved')),
    el('p',star?pick('1 yıldız kazandı','Gained a star'):pick('Takıma katılıyor','Joins your team'),'star-note'));
  status.textContent=s.opponentChosen?pick('Sonraki savaş hazırlanıyor…','Preparing the next battle…'):pick('Rakibin seçimi bekleniyor…','Waiting for your opponent…');
  if(acknowledged===chosen.heroId||acknowledged===chosen.offerId)return;
  acknowledged=chosen.heroId||chosen.offerId;
  if(!star||!scene||root.closest?.('[data-instant="true"]'))return;
  const target=Array.from(field.children).find(b=>b.getAttribute('data-key')===hero?.id),from=list.children[0];
  if(!target||!from.animate)return;
  // Fly a copy above the drawer so its clipped corners cannot mask the star.
  const a=from.getBoundingClientRect(),b=target.getBoundingClientRect(),bounds=panel.getBoundingClientRect();
  const trail=from.cloneNode(true);
  trail.setAttribute('aria-hidden','true');
  Object.assign(trail.style,{position:'absolute',pointerEvents:'none',zIndex:'5',left:(a.x-bounds.x)+'px',top:(a.y-bounds.y)+'px',width:a.width+'px'});
  panel.append(trail);
  const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+8-a.y-a.height/2;
  const flight=trail.animate([{transform:'translate(0,0)'},{transform:'translate('+dx+'px,'+dy+'px) scale(.27)',opacity:0}],{duration:620,easing:'ease-in-out'});
  flight.onfinish=flight.oncancel=()=>trail.remove();
 }
 function render(){
  if(disposed||!data)return;
  const s=data.series,seat=data.seat,team=data.teams[seat],chosen=s.chosen;
  const current=JSON.stringify([s.phase,s.round,s.wins,s.offers,chosen,s.opponentChosen,team,mode,offerId,outId,heroId,busy]);
  renderTimer();
  // A poll with nothing but a new clock must not steal a pending tap,
  // reset the scroll position or replay an animation.
  if(current===lastView)return;
  lastView=current;
  const scoreText=seriesScoreText(s,seat,data.names,english);
  score.setAttribute('aria-label',scoreText);
  score.replaceChildren(el('small',pick('SERİ SKORU','SERIES SCORE')),el('span',pick('MAVİ','BLUE')),
   el('b',String(s.wins[seat])),el('i','♦'),el('b',String(s.wins[1-seat])),el('span',pick('KIRMIZI','RED')),el('span',scoreText,'series-score-text'));
  const next=completedRound+1;
  title.textContent=pick(next===2?'İKİNCİ TURA HAZIRLIK':next+'. TURA HAZIRLIK','PREPARE FOR ROUND '+next);
  tabs.hidden=s.phase!=='choice';confirm.hidden=!!chosen||tabs.hidden;
  for(const [button,id] of [[replaceTab,'replace'],[strengthenTab,'strengthen']]){
   button.setAttribute('aria-checked',String(mode===id));button.disabled=!!chosen||busy;
  }
  list.replaceChildren();
  const offers=s.offers||[],offer=offers.find(item=>item.id===offerId);
  renderField(team,offer,chosen);
  if(tabs.hidden){title.textContent=pick('Savaş sonucu işleniyor…','Recording the battle…');return;}
  if(chosen){saved(team,chosen,s);return;}
  if(!mode){
   list.append(el('h3',pick('Bu tur ne yapacaksın?','What will you do this round?')));confirm.disabled=true;
  }else if(mode==='strengthen')strengthen(team);
  else replace(team,offers,offer);
 }
 function renderTimer(){
  const s=data?.series;
  if(!s||s.phase!=='choice'||s.chosen||!s.deadline){timeLeft.hidden=true;finalCountdown.hidden=true;return;}
  const current=data.serverNow+(now()-data.receivedAt);
  const start=s.choiceStartsAt??s.deadline-SERIES_CHOICE_MS,total=Math.max(1,s.deadline-start);
  const seconds=Math.ceil(Math.max(0,Math.min(total,s.deadline-current))/1000);
  timeLeft.hidden=false;
  const label=pick(seconds+' saniye kaldı',seconds+' seconds left');
  timeLeft.textContent=String(seconds);timeLeft.setAttribute('aria-label',label);
  finalCountdown.hidden=seconds<1||seconds>5;
  if(!finalCountdown.hidden){finalCountdown.children[1].textContent=String(seconds);finalCountdown.setAttribute('aria-label',label);}
 }
 async function load(){
  const response=await fetcher('/api/series-choice?'+new URLSearchParams({code,token}),{cache:'no-store'});
  const value=await response.json();if(!response.ok)throw Error(value.error||pick('Seri bilgisi alınamadı','Could not load the series'));
  return {...value,receivedAt:now()};
 }
 function settle(value,submitted){
  if(disposed||finished)return;
  const s=value.series;
  if(s.phase==='done'){finished=true;stop();panel.remove();onDone?.(value);return;}
  if(s.phase==='battle'&&s.round>completedRound){
   finished=true;stop();
   const advance=()=>{if(!disposed)navigate(code,token,value.battleKey);};
   // The server can atomically apply both choices in the POST (notably
   // against a bot). Animate the accepted choice using the prior roster.
   if(submitted&&scene&&data&&!root.closest?.('[data-instant="true"]')){
    data.series={...data.series,chosen:submitted,opponentChosen:true};render();
    play('light');departure=setTimer(advance,730);
   }else advance();
   return;
  }
  data=value;scene?.setScore(s,data.seat);scene?.ready(s,data.serverNow);
  render();
 }
 async function poll(){
  if(disposed||finished)return;
  const request=version;
  if(!busy)try{
   const value=await load();
   if(request===version&&!disposed&&!finished){if(status.textContent.startsWith('⚠')){status.textContent='';lastView='';}settle(value);}
  }catch(error){if(request===version&&!disposed&&!finished)status.textContent='⚠ '+error.message;}
  if(!disposed&&!finished)pollTimer=setTimer(poll,1500);
 }
 function tick(){if(disposed||finished)return;renderTimer();tickTimer=setTimer(tick,250);}
 function stop(){clearTimer(pollTimer);clearTimer(tickTimer);clearTimer(departure);}
 async function submit(){
  if(busy||finished||disposed||!data||confirm.disabled||data.series.phase!=='choice'||data.series.chosen)return;
  const choice=mode==='strengthen'?{type:'strengthen',heroId}:{type:'replace',offerId,outId};
  if(mode==='strengthen'?!heroId:!(offerId&&outId))return;
  busy=true;version++;render();status.textContent='';
  try{
   const response=await fetcher('/api/series-choice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,round:data.series.round,choice})});
   const value=await response.json();if(!response.ok)throw Error(value.error||pick('Seçim kaydedilemedi','Could not save the choice'));
   busy=false;settle({...value,receivedAt:now()},choice);if(!finished&&!disposed)play('light');
  }catch(error){
   if(disposed)return;
   status.textContent='⚠ '+error.message;
   try{settle(await load());}catch{}
  }finally{busy=false;if(!finished)render();}
 }
 void poll();tick();
 return {destroy(){disposed=true;stop();panel.remove();},snapshot:()=>({data,mode,offerId,outId,heroId})};
}
