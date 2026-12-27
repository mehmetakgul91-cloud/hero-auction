// Between-battle choice of a best-of-N series: replace one hero with an offer,
// or give one hero a star. The server owns offers, timers and results.
import {SERIES_MAX_STARS,SERIES_STAR_BONUS} from './series-rules.js';
import {TEAM_BONDS,BOND_IDS,bondName,heroBond,countBonds,bondTier} from './team-bonds.js';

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
 // Heroes past a bond's size add nothing, so only counts up to the size matter.
 const shown=(id,n)=>Math.min(n||0,TEAM_BONDS[id].size);
 return BOND_IDS.filter(id=>shown(id,before[id])!==shown(id,after[id])).map(id=>{
  const from=before[id]||0,to=after[id]||0;
  return {id,from,to,size:TEAM_BONDS[id].size,tierFrom:bondTier(id,from),tierTo:bondTier(id,to)};
 }).sort((a,b)=>(b.to>b.from)-(a.to>a.from));
}

export function swapBondText(changes,english=false){
 if(!changes.length)return english?'Bonds stay the same':'Bağlar değişmez';
 return changes.map(({id,from,to,size,tierFrom,tierTo})=>{
  const b=TEAM_BONDS[id],head=b.icon+' '+bondName(id,english?'en':'tr')+' '+to+'/'+size;
  if(to>from){
   if(tierTo===2&&tierFrom<2)return head+(english?' complete':' tamamlanır');
   if(tierTo===1&&tierFrom===0)return head+(english?' small bonus':' küçük bonus');
   return head;
  }
  if(tierTo<tierFrom)return head+(tierTo===0?(english?', bonus lost':', bonus gider'):(english?', full bonus lost':', tam bonus gider'));
  return head;
 }).join(' · ');
}

export function mountSeriesChoice({root,code,token,completedKey,english=false,fetcher=fetch,navigate,onDone,now=()=>Date.now(),setTimer=setTimeout,clearTimer=clearTimeout}){
 const doc=root.ownerDocument,pick=(tr,en)=>english?en:tr;
 const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const completedRound=battleRoundOf(completedKey);
 const panel=el('section',undefined,'series-choice');panel.setAttribute('aria-labelledby','series-choice-title');
 const caption=el('small','','series-caption');
 const title=el('h2','','series-title');title.id='series-choice-title';
 const score=el('div','','series-score');score.setAttribute('role','status');
 const timer=el('div',undefined,'series-timer'),bar=el('span');timer.append(bar);timer.hidden=true;
 const tabs=el('div',undefined,'series-tabs');tabs.setAttribute('role','tablist');
 const replaceTab=el('button',pick('Değiştir','Replace'),'series-tab'),strengthenTab=el('button',pick('Güçlendir','Strengthen'),'series-tab');
 for(const tab of [replaceTab,strengthenTab]){tab.type='button';tab.setAttribute('role','tab');tabs.append(tab);}
 const hint=el('p','','series-hint');
 const bonds=el('div',undefined,'series-bonds');bonds.hidden=true;
 const list=el('div',undefined,'series-list');
 const confirm=el('button',pick('Seçimi onayla','Confirm choice'),'primary series-confirm');confirm.type='button';
 const status=el('p','','series-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 panel.append(caption,title,score,timer,tabs,bonds,hint,list,confirm,status);
 root.append(panel);
 let data=null,mode='strengthen',offerId=null,outId=null,heroId=null,busy=false,disposed=false,pollTimer=null,tickTimer=null,finished=false;

 function names(){return data?.names||[];}
 function selectMode(next){mode=next;offerId=null;outId=null;heroId=null;render();}
 replaceTab.onclick=()=>selectMode('replace');strengthenTab.onclick=()=>selectMode('strengthen');

 function heroRow(hero,{selected,disabled,label,detail,team}){
  const row=el('button',undefined,'series-hero');row.type='button';row.disabled=!!disabled;row.setAttribute('aria-pressed',String(!!selected));
  const main=el('span',undefined,'series-hero-main'),info=el('small',(roleNames[english?'en':'tr'][hero.role]||hero.role||'')+(hero.stars!==undefined?' · '+stars(hero.stars):''));
  if(team){const chip=bondChip(seriesHeroBond(hero),team);if(chip)info.append(chip);}
  main.append(el('strong',hero.name),info);
  const side=el('span',label||'','series-hero-side');
  row.append(main,side);if(detail)row.append(el('small',detail,'series-hero-detail'));
  return row;
 }
 const paint=(node,color)=>{if(node.style.setProperty)node.style.setProperty('--bond',color);else node.style['--bond']=color;};
 // A coloured mark with the bond's icon and name; filled once the bond works.
 function bondChip(id,team){
  if(!id||!TEAM_BONDS[id])return null;
  const b=TEAM_BONDS[id],chip=el('span',b.icon+' '+bondName(id,english?'en':'tr'),'series-bond');
  chip.setAttribute('data-bond',id);chip.setAttribute('data-tier',String(bondTier(id,countBonds(team)[id]||0)));paint(chip,b.color);
  return chip;
 }
 // What the offer does for the team's bonds if it replaces a hero outside them.
 function offerBondText(team,offer){
  const id=seriesHeroBond(offer);
  if(!id)return offer.bond?bondLabel(offer.bond,english):pick('Bağı yok','No bond');
  const have=countBonds(team)[id]||0,size=TEAM_BONDS[id].size,next=Math.min(size,have+1),b=TEAM_BONDS[id],name=b.icon+' '+bondName(id,english?'en':'tr');
  if(have>=size)return name+' '+have+'/'+size+pick(' · bağ zaten tamam',' · already complete');
  return name+' '+next+'/'+size+(bondTier(id,next)>bondTier(id,have)?(next===size?pick(' tamamlar',' completes'):pick(' küçük bonus',' small bonus')):'');
 }
 function renderBonds(team){
  const items=teamBondList(team);bonds.replaceChildren();bonds.hidden=!items.length;
  if(!items.length)return;
  bonds.append(el('span',pick('Bağların','Your bonds'),'series-bonds-label'));
  for(const item of items){
   const b=TEAM_BONDS[item.id],chip=el('span',b.icon+' '+bondName(item.id,english?'en':'tr')+' ','series-bond');
   chip.append(el('b',item.count+'/'+item.size));chip.setAttribute('data-bond',item.id);chip.setAttribute('data-tier',String(item.tier));paint(chip,b.color);
   bonds.append(chip);
  }
 }

 function render(){
  if(disposed||!data)return;
  const s=data.series,seat=data.seat;
  caption.textContent=pick('SERİ','SERIES')+' · '+s.length+' '+pick('TUR','ROUNDS');
  score.textContent=seriesScoreText(s,seat,names(),english);
  const chosen=s.chosen;
  if(s.phase==='choice'&&!chosen){
   title.textContent=pick(s.round+'. savaş öncesi seçimin','Choice before battle '+s.round);
   tabs.hidden=false;confirm.hidden=false;list.replaceChildren();
   replaceTab.setAttribute('aria-selected',String(mode==='replace'));strengthenTab.setAttribute('aria-selected',String(mode==='strengthen'));
   const team=data.teams[seat];
   renderBonds(team);
   if(mode==='strengthen'){
    hint.textContent=pick('Bir kahramana yıldız ver: tüm değerleri +%'+Math.round(SERIES_STAR_BONUS*100)+'. En fazla '+SERIES_MAX_STARS+' yıldız.','Give one hero a star: all stats +'+Math.round(SERIES_STAR_BONUS*100)+'%. Up to '+SERIES_MAX_STARS+' stars.');
    for(const hero of team){const full=hero.stars>=SERIES_MAX_STARS;const row=heroRow(hero,{selected:heroId===hero.id,disabled:full,team,label:full?pick('En üst','Max'):'+%'+Math.round(SERIES_STAR_BONUS*100)});row.onclick=()=>{heroId=hero.id;render();};list.append(row);}
    confirm.disabled=busy||!heroId;
   }else{
    if(!offerId){
     hint.textContent=pick('Takıma alınacak kahramanı seç.','Pick the hero to bring in.');
     for(const offer of s.offers||[]){const row=heroRow(offer,{selected:false,label:pick('Seç','Pick'),detail:offerBondText(team,offer)});row.onclick=()=>{offerId=offer.id;render();};list.append(row);}
     confirm.disabled=true;
    }else{
     const offer=(s.offers||[]).find(item=>item.id===offerId);
     hint.textContent=pick((offer?.name||'')+' kimin yerine geçsin?','Who does '+(offer?.name||'')+' replace?');
     const back=el('button',pick('← Başka kahraman seç','← Pick another hero'),'series-back');back.type='button';back.onclick=()=>{offerId=null;outId=null;render();};list.append(back);
     for(const hero of team){const row=heroRow(hero,{selected:outId===hero.id,team,label:pick('Çıkar','Swap out'),detail:offer?swapBondText(swapBondChanges(team,offer,hero.id),english):''});row.onclick=()=>{outId=hero.id;render();};list.append(row);}
     confirm.disabled=busy||!outId;
    }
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
  if(!s||s.phase!=='choice'||!s.deadline){timer.hidden=true;return;}
  const offset=(data.serverNow||now())-data.receivedAt,current=now()+offset;
  const start=s.choiceStartsAt||s.deadline-30000,total=Math.max(1,s.deadline-start),left=Math.max(0,s.deadline-current);
  timer.hidden=false;bar.style.width=Math.min(100,left/total*100)+'%';
  timer.setAttribute('aria-label',pick(Math.ceil(left/1000)+' saniye kaldı',Math.ceil(left/1000)+' seconds left'));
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
