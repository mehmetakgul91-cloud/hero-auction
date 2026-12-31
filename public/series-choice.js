// Between-battle choice of a best-of-N series: replace one hero with an offer,
// or give one hero a star. The server owns offers, timers and results.
import {heroRarity,heroRarityLabel} from './hero-rarity.js';
import {SERIES_MAX_STARS,SERIES_STAR_BONUS} from './series-rules.js';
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

export function mountSeriesChoice({root,code,token,completedKey,english=false,fetcher=fetch,navigate,onDone,now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}){
 const doc=root.ownerDocument,pick=(tr,en)=>english?en:tr,lang=english?'en':'tr';
 const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const completedRound=battleRoundOf(completedKey),bonus=Math.round(SERIES_STAR_BONUS*100);
 const panel=el('section',undefined,'series-choice');panel.setAttribute('aria-labelledby','series-choice-title');
 const head=el('div',undefined,'series-head');
 const caption=el('small','','series-caption');
 const score=el('div','','series-score');score.setAttribute('role','status');
 const timer=el('div',undefined,'series-timer'),bar=el('span'),timeLeft=el('small','','series-time-left');timer.append(bar);timer.hidden=true;timeLeft.hidden=true;
 head.append(caption,score,timeLeft,timer);
 const title=el('h2','','series-title');title.id='series-choice-title';
 const finalCountdown=el('div',undefined,'series-final-countdown');
 finalCountdown.setAttribute('role','timer');finalCountdown.setAttribute('aria-live','off');finalCountdown.hidden=true;
 const finalCountdownLabel=el('small',pick('Son saniyeler','Final seconds')),finalCountdownNumber=el('strong','');
 finalCountdown.append(finalCountdownLabel,finalCountdownNumber);
 // Two large choices instead of tabs: what each one does is written on it.
 const tabs=el('div',undefined,'series-tabs');tabs.setAttribute('role','radiogroup');tabs.setAttribute('aria-labelledby','series-choice-title');
 const modeCard=(id,icon,name,text)=>{const card=el('button',undefined,'series-tab');card.type='button';card.setAttribute('role','radio');card.setAttribute('data-mode',id);card.append(el('span',icon,'series-tab-icon'),el('strong',name),el('small',text));tabs.append(card);return card;};
 const replaceTab=modeCard('replace','⇄',pick('Değiştir','Replace'),pick('Yeni bir kahraman al','Bring in a new hero'));
 const strengthenTab=modeCard('strengthen','★',pick('Güçlendir','Strengthen'),pick('Yıldız ver, değerler +%'+bonus,'Give a star, stats +'+bonus+'%'));
 const bonds=el('div',undefined,'series-bonds');bonds.hidden=true;
 const steps=el('ol',undefined,'series-steps');steps.hidden=true;
 const picked=el('div',undefined,'series-picked');picked.hidden=true;
 const hint=el('p','','series-hint');
 const list=el('div',undefined,'series-list');
 const summary=el('p','','series-summary');summary.hidden=true;
 const confirm=el('button',pick('Seçimi onayla','Confirm choice'),'primary series-confirm');confirm.type='button';
 const status=el('p','','series-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 panel.append(finalCountdown,head,title,tabs,bonds,steps,picked,hint,list,summary,confirm,status);
 root.append(panel);
 let data=null,mode=null,offerId=null,outId=null,heroId=null,busy=false,disposed=false,pollTimer=null,tickTimer=null,finished=false;

 function names(){return data?.names||[];}
 function selectMode(next){mode=next;offerId=null;outId=null;heroId=null;render();}
 replaceTab.onclick=()=>selectMode('replace');strengthenTab.onclick=()=>selectMode('strengthen');
 const roleOf=hero=>roleNames[lang][hero.role]||hero.role||'';
 function rarityChip(hero){
  const rarity=heroRarity(hero),chip=el('span',heroRarityLabel(rarity,lang),'series-rarity');
  chip.setAttribute('data-rarity',rarity);
  return chip;
 }

 function heroRow(hero,{selected,disabled,label,detail,team,tone}){
  const row=el('button',undefined,'series-hero');row.type='button';row.disabled=!!disabled;row.setAttribute('aria-pressed',String(!!selected));
  if(tone)row.setAttribute('data-tone',tone);
  const mark=el('span',selected?'✓':'','series-hero-mark');mark.setAttribute('aria-hidden','true');
  const main=el('span',undefined,'series-hero-main'),info=el('small',roleOf(hero)+(hero.stars!==undefined?' · '+stars(hero.stars):''));
  info.append(rarityChip(hero));
  const chip=bondChip(seriesHeroBond(hero),team||[hero]);if(chip)info.append(chip);
  main.append(el('strong',hero.name),info);
  if(detail)main.append(el('small',detail,'series-hero-detail'));
  row.append(mark,main,el('span',label||'','series-hero-side'));
  return row;
 }
 const paint=(node,color)=>{if(node.style.setProperty)node.style.setProperty('--bond',color);else node.style['--bond']=color;};
 // A coloured mark with the bond's icon and name; filled once the bond works.
 function bondChip(id,team){
  if(!id||!TEAM_BONDS[id])return null;
  const b=TEAM_BONDS[id],chip=el('span',b.icon+' '+bondName(id,lang),'series-bond');
  chip.setAttribute('data-bond',id);chip.setAttribute('data-tier',String(bondTier(id,countBonds(team)[id]||0)));paint(chip,b.color);
  return chip;
 }
 // What the offer does for the team's bonds if it replaces a hero outside them.
 function offerBondText(team,offer){
  const id=seriesHeroBond(offer);
  if(!id)return offer.bond?bondLabel(offer.bond,english):pick('Bağı yok','No bond');
  const have=countBonds(team)[id]||0,size=TEAM_BONDS[id].size,next=Math.min(size,have+1),b=TEAM_BONDS[id],name=b.icon+' '+bondName(id,lang);
  if(have>=MAX_BOND_COUNT)return name+pick(' · bağ en güçlü halinde',' · bond already at its strongest');
  if(have>=size)return name+pick(' güçlenir: ',' grows to ')+bondPercent(id,have+1,lang);
  return name+' '+next+'/'+size+(bondTier(id,next)>bondTier(id,have)?(next===size?pick(' tamamlar',' completes'):pick(' küçük bonus',' small bonus')):'');
 }
 function renderBonds(team){
  const items=teamBondList(team);bonds.replaceChildren();bonds.hidden=!items.length;
  if(!items.length)return;
  bonds.append(el('span',pick('Bağların','Your bonds'),'series-bonds-label'));
  for(const item of items){
   const b=TEAM_BONDS[item.id],chip=el('span',b.icon+' '+bondName(item.id,lang)+' ','series-bond');
   chip.append(el('b',bondCountLabel(item.id,item.count,lang)));chip.setAttribute('data-bond',item.id);chip.setAttribute('data-tier',String(item.tier));paint(chip,b.color);
   bonds.append(chip);
  }
 }
 function renderSteps(current){
  steps.replaceChildren();steps.hidden=false;
  [pick('Gelecek kahraman','Hero in'),pick('Çıkacak kahraman','Hero out')].forEach((text,index)=>{
   const item=el('li',undefined,'series-step');item.setAttribute('data-state',index<current?'done':index===current?'current':'next');
   item.append(el('span',index<current?'✓':String(index+1),'series-step-number'),el('span',text));steps.append(item);
  });
 }
 function renderPicked(offer,team){
  picked.replaceChildren();picked.hidden=false;
  const info=el('span',undefined,'series-picked-main');
  info.append(el('small',pick('Takıma girecek','Coming in')),el('strong',offer.name));
  const line=el('small',roleOf(offer));line.append(rarityChip(offer));const chip=bondChip(seriesHeroBond(offer),[...team,offer]);if(chip)line.append(chip);info.append(line);
  const back=el('button',pick('Başkasını seç','Pick another'),'series-back');back.type='button';back.onclick=()=>{offerId=null;outId=null;render();};
  picked.append(info,back);
 }
 function showSummary(text){summary.textContent=text||'';summary.hidden=!text;}

 function render(){
  if(disposed||!data)return;
  const s=data.series,seat=data.seat;
  caption.textContent=pick('SERİ','SERIES')+' · '+s.length+' '+pick('TUR','ROUNDS')+(s.phase==='choice'?' · '+pick(s.round+'. SAVAŞ ÖNCESİ','BEFORE BATTLE '+s.round):'');
  score.textContent=seriesScoreText(s,seat,names(),english);
  const chosen=s.chosen;
  steps.hidden=true;picked.hidden=true;showSummary('');
  if(s.phase==='choice'&&!chosen){
   title.textContent=pick('Bu tur ne yapacaksın?','What will you do this round?');
   tabs.hidden=false;confirm.hidden=false;list.replaceChildren();
   for(const [tab,id] of [[replaceTab,'replace'],[strengthenTab,'strengthen']]){tab.setAttribute('aria-checked',String(mode===id));tab.setAttribute('aria-selected',String(mode===id));}
   const team=data.teams[seat];
   renderBonds(team);
   if(!mode){
    hint.textContent=pick('Seçmezsen süre bitince en güçlü kahramanın yıldız alır.','If you don’t choose, your strongest hero gets a star when time runs out.');
    confirm.textContent=pick('Önce bir seçenek seç','Pick an option first');confirm.disabled=true;
   }else if(mode==='strengthen'){
    hint.textContent=pick('Yıldız verilecek kahramanı seç. En fazla '+SERIES_MAX_STARS+' yıldız.','Pick the hero to get a star. Up to '+SERIES_MAX_STARS+' stars.');
    for(const hero of team){
     const full=hero.stars>=SERIES_MAX_STARS,selected=heroId===hero.id;
     const row=heroRow(hero,{selected,disabled:full,team,label:full?pick('En üst','Max'):selected?stars((hero.stars||0)+1):'+%'+bonus});
     row.onclick=()=>{heroId=hero.id;render();};list.append(row);
    }
    const hero=team.find(item=>item.id===heroId);
    showSummary(hero?pick(hero.name+' '+stars((hero.stars||0)+1)+' olur: tüm değerleri +%'+bonus+'.',hero.name+' becomes '+stars((hero.stars||0)+1)+': all stats +'+bonus+'%.'):'');
    confirm.textContent=pick('Yıldızı ver','Give the star');confirm.disabled=busy||!heroId;
   }else if(!offerId){
    renderSteps(0);
    hint.textContent=pick('Takıma kimi almak istersin?','Who do you want to bring in?');
    for(const offer of s.offers||[]){const row=heroRow(offer,{selected:false,team:[...team,offer],label:pick('Seç','Pick'),detail:offerBondText(team,offer)});row.onclick=()=>{offerId=offer.id;render();};list.append(row);}
    confirm.textContent=pick('Değişimi onayla','Confirm the swap');confirm.disabled=true;
   }else{
    const offer=(s.offers||[]).find(item=>item.id===offerId)||{name:''};
    renderSteps(1);renderPicked(offer,team);
    hint.textContent=pick(offer.name+' kimin yerine geçsin?','Who does '+offer.name+' replace?');
    for(const hero of team){const selected=outId===hero.id;const row=heroRow(hero,{selected,team,tone:'out',label:selected?pick('Çıkacak','Leaving'):pick('Çıkar','Swap out'),detail:swapBondText(swapBondChanges(team,offer,hero.id),english)});row.onclick=()=>{outId=hero.id;render();};list.append(row);}
    const out=team.find(item=>item.id===outId);
    showSummary(out?pick(out.name+' çıkar, '+offer.name+' girer.',out.name+' leaves, '+offer.name+' joins.'):'');
    confirm.textContent=pick('Değişimi onayla','Confirm the swap');confirm.disabled=busy||!outId;
   }
  }else{
   tabs.hidden=true;confirm.hidden=true;list.replaceChildren();hint.textContent='';bonds.hidden=true;
   if(s.phase==='choice'){title.textContent=pick('Seçimin kaydedildi','Choice saved');status.textContent=s.opponentChosen?pick('Sonraki savaş hazırlanıyor…','Preparing the next battle…'):pick('Rakibin seçimi bekleniyor…','Waiting for your opponent…');}
   else if(s.phase==='battle'&&s.round===completedRound){title.textContent=pick('Savaş sonucu işleniyor…','Recording the battle…');}
   else if(s.phase==='battle'){title.textContent=pick(s.round+'. savaş başlıyor','Battle '+s.round+' is starting');}
  }
  renderTimer();
 }

 function renderTimer(){
  const s=data?.series;
  if(!s||s.phase!=='choice'||!s.deadline){timer.hidden=true;timeLeft.hidden=true;finalCountdown.hidden=true;return;}
  const offset=(data.serverNow||now())-data.receivedAt,current=now()+offset;
  const start=s.choiceStartsAt||s.deadline-30000,total=Math.max(1,s.deadline-start),left=Math.max(0,s.deadline-current);
  const seconds=Math.ceil(left/1000);
  timer.hidden=false;timeLeft.hidden=false;bar.style.width=Math.min(100,left/total*100)+'%';timer.setAttribute('data-low',String(seconds<=10));
  // The server's deadline is unchanged. Warn only a seat that has not
  // confirmed a choice; never block a last-second tap on a hero or Confirm.
  finalCountdown.hidden=!!s.chosen||seconds<1||seconds>5;
  if(!finalCountdown.hidden){
   const number=String(seconds),label=pick(seconds+' saniye kaldı',seconds+' seconds left');
   if(finalCountdownNumber.textContent!==number)finalCountdownNumber.textContent=number;
   finalCountdown.setAttribute('aria-label',label);
  }
  timeLeft.textContent=pick(seconds+' sn',seconds+' s');
  timer.setAttribute('aria-label',pick(seconds+' saniye kaldı',seconds+' seconds left'));
 }

 async function load(){
  const response=await fetcher('/api/series-choice?'+new URLSearchParams({code,token}),{cache:'no-store'});
  const value=await response.json();if(!response.ok)throw Error(value.error||pick('Seri bilgisi alınamadı','Could not load the series'));
  return {...value,receivedAt:now()};
 }
 function settle(value){
  data=value;
  const s=data.series;
  if(s.phase==='done'){finish();return;}
  if(s.phase==='battle'&&s.round>completedRound){finished=true;stop();navigate(code,token,data.battleKey);return;}
  if(s.phase==='choice'&&s.chosen&&mode){/* keep view */}
  render();
 }
 async function poll(){
  if(disposed||finished)return;
  try{settle(await load());}catch(error){if(!disposed)status.textContent='⚠ '+error.message;}
  if(!disposed&&!finished)pollTimer=setTimer(poll,1500);
 }
 function tick(){if(disposed)return;renderTimer();tickTimer=setTimer(tick,250);}
 function stop(){clearTimer(pollTimer);clearTimer(tickTimer);}
 function finish(){if(finished)return;finished=true;stop();panel.remove();onDone?.(data);}
 confirm.onclick=async()=>{
  if(busy||!data)return;
  const choice=mode==='strengthen'?{type:'strengthen',heroId}:{type:'replace',offerId,outId};
  if(mode==='strengthen'?!heroId:!(offerId&&outId))return;
  busy=true;render();status.textContent='';
  try{
   const response=await fetcher('/api/series-choice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,round:data.series.round,choice})});
   const value=await response.json();if(!response.ok)throw Error(value.error||pick('Seçim kaydedilemedi','Could not save the choice'));
   settle({...value,receivedAt:now()});
  }catch(error){status.textContent='⚠ '+error.message;try{settle(await load());}catch{}}
  finally{busy=false;if(!finished)render();}
 };
 void poll();tick();
 return {destroy(){disposed=true;stop();panel.remove();},snapshot:()=>({data,mode,offerId,outId,heroId})};
}
