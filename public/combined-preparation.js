import {buildDefaultFormation,validateFormation,swapSameLaneHeroes,preparationCenterSlot} from './preparation-formation.js';
import {activeBonds,bondTextAt,bondName,bondSize,TEAM_BONDS,COMMANDER_BONDS} from './team-bonds.js';
import {COMMANDER_NORMAL_STYLES,commanderStyleRule,commanderTimingText} from './commander-timing.js';
import {renderCommanderSkills} from './commander-profile-view.js';

const copy=value=>structuredClone(value);
const roleField={tank:'defense',fighter:'attack',assassin:'attack',energy:'attack',support:'healingRate'};
const roleBranch={tank:'defense',fighter:'attack',assassin:'attack',energy:'magic',support:'support'};
const portraits={attack:'/images/optimized/commander-attack.bad033e5f738a797.webp',defense:'/images/optimized/commander-defense.d1127052dd9f841b.webp',magic:'/images/optimized/commander-magic.86e58333914984ea.webp',support:'/images/optimized/commander-support.d6ec4a88632b972d.webp'};

// This controller never calculates battle stats. Every before/after value comes
// from the server's live preparation engine for this exact local formation.
export function createCombinedPreparationState({matchKey,team,preparation,request,saveDraft=()=>{},beforeConfirm=()=>{},onLocked=()=>{},onChange=()=>{},onStarted=()=>{}}){
 if(!validateFormation(preparation,team))throw Error('Invalid preparation');
 let state={formation:copy(preparation),formationLocked:!!preparation.ready,options:[],baseline:null,selected:null,normalStyle:0,selectedHeroSlot:null,locked:null,ready:[],busy:false,previewPending:true,error:null,uncertain:false,required:false};
 let disposed=false,started=false,revision=0,loading=false,refreshAgain=false;
 const publish=()=>{if(!disposed)onChange({...state})};
 const blocked=()=>disposed||state.busy||!!state.locked||state.uncertain||state.error==='MATCH_CHANGED';
 function apply(data){
  if(disposed)return;
  if(data.matchKey!==matchKey)throw Error('MATCH_CHANGED');
  const locked=data.selection??data.commanderSelection?.profile??null;
  if(data.preparation&&(data.preparation.ready||locked)){
   if(!validateFormation(data.preparation,team))throw Error('Invalid preparation');
   state.formation=copy(data.preparation);state.formationLocked=!!data.preparation.ready;state.selectedHeroSlot=null;
  }
  if(data.options){state.options=data.options;state.baseline=data.baseline;}
  // Later battles of a series keep the first battle's commander.
  if(data.seriesCommander?.commanderId){state.seriesCommander=data.seriesCommander.commanderId;if(!locked)state.selected=state.seriesCommander;}
  state.locked=locked;state.selected=locked?.commanderId??state.selected;if(locked)state.normalStyle=locked.normalStyle??0;
  state.ready=data.commanderSelection?.ready??data.ready??[];
  state.error=null;state.uncertain=false;state.previewPending=false;
  if(locked)onLocked(copy(state.formation));
  publish();
  if(data.started&&!started){started=true;onStarted(data);}
 }
 async function refresh(){
  if(disposed||state.busy)return;
  if(loading){refreshAgain=true;return;}
  loading=true;publish();const current=revision,formation=copy(state.formation);
  try{const data=await request('preview',{formation});if(current===revision)apply(data);}
  catch(error){if(current===revision&&!disposed){state.error=error.message;state.previewPending=false;publish();}}
  finally{loading=false;if(refreshAgain&&!disposed){refreshAgain=false;void refresh();}}
 }
 async function confirm(){
  if(blocked())return;
  if(!state.selected){state.required=true;publish();return;}
  if(state.previewPending||state.error||!state.options.some(o=>o.commanderId===state.selected))return;
  revision++;state.busy=true;state.selectedHeroSlot=null;publish();
  const formation=copy(state.formation),commanderId=state.selected,normalStyle=state.normalStyle;
  try{await beforeConfirm();if(disposed)return;apply(await request('confirm',{formation,commanderId,normalStyle}));}
  catch(error){
   if(disposed)return;
   const original=error.message;
   // A lost response may have locked both choices. Reconcile before allowing
   // another commander or lane change; never blindly repeat the write.
   try{apply(await request('preview',{formation}));if(!state.locked)state.error=original;}
   catch(recovery){state.error=recovery.message;state.uncertain=true;}
  }finally{state.busy=false;publish();}
 }
 function editFormation(formation){
  state.formation=formation;state.selectedHeroSlot=null;
  revision++;state.previewPending=true;state.error=null;state.baseline=null;state.options=[];publish();
  void Promise.resolve(saveDraft(copy(state.formation))).catch(()=>{});void refresh();
 }
 return {refresh,confirm,snapshot:()=>copy(state),
  select(id){if(blocked()||state.seriesCommander&&id!==state.seriesCommander||!state.options.some(o=>o.commanderId===id))return;if(state.selected!==id)state.normalStyle=0;state.selected=id;state.required=false;publish();},
  selectStyle(style){if(blocked()||!state.selected||![0,1,2].includes(style))return;state.normalStyle=style;publish();},
  move(slot,lane){
   if(blocked()||state.formationLocked||!Number.isInteger(slot)||slot<0||slot>=5||!['front','back'].includes(lane)||state.formation.lanes[slot]===lane)return;
   const formation={...state.formation,lanes:[...state.formation.lanes]};formation.lanes[slot]=lane;editFormation(formation);
  },
  reset(){if(!blocked()&&!state.formationLocked){state.selected=state.seriesCommander||null;state.required=false;editFormation(buildDefaultFormation(team));}},
  selectHero(slot){
   if(blocked()||state.formationLocked||!Number.isInteger(slot)||slot<0||slot>=5)return;
   const first=state.selectedHeroSlot;
   if(first===slot){state.selectedHeroSlot=null;publish();return;}
   if(first===null||state.formation.lanes[first]!==state.formation.lanes[slot]){state.selectedHeroSlot=slot;publish();return;}
   const next=swapSameLaneHeroes(state.formation,team,first,slot);if(next)editFormation(next);
  },destroy(){disposed=true;revision++;},resolve:apply};
}

export function mountCombinedPreparation({root,code,token,matchKey,team,preparation,english=false,draft,getPortrait=async()=>null,onStarted,fetcher=fetch,getAuthToken=()=>JSON.parse(localStorage.getItem('hero-auction-login')||'null')?.authToken}){
 const doc=root.ownerDocument,pick=(tr,en)=>english?en:tr;
 const el=(tag,text,cls)=>{const node=doc.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;return node;};
 const fmt=n=>Number(n??0).toLocaleString(english?'en-US':'tr-TR',{maximumFractionDigits:2}),delta=n=>(n>0?'+':'')+fmt(n);
 const names={attack:pick('Saldırı','Attack'),defense:pick('Savunma','Defense'),magic:pick('Büyücü','Mage'),support:pick('Destek','Support')};
 const roleNames={tank:pick('Tank','Tank'),fighter:pick('Savaşçı','Fighter'),assassin:pick('Suikastçı','Assassin'),energy:pick('Büyücü','Mage'),support:pick('Şifacı','Healer')};
 const labels={attack:pick('Saldırı','Attack'),defense:pick('Savunma','Defense'),maxHp:pick('Can','HP'),speed:pick('Hız','Speed'),healingRate:pick('Şifa oranı (%)','Healing rate (%)'),healingPower:pick('Şifa gücü','Healing power')};
 root.hidden=false;root.className='combined-preparation';root.setAttribute('aria-labelledby','combined-preparation-title');
 // The drafted five never change here, so their bonds are drawn once.
 let bondList=null,boostable=[],lastStyles='';
 // "1/3" before a bond is full, then the number of heroes that strengthen it.
 const bondCount=(id,count)=>count<bondSize(id)?count+'/'+bondSize(id):count+' '+pick('kahraman','heroes');
 function bondSection(){
  const section=el('section',undefined,'bond-panel'),language=english?'en':'tr',active=activeBonds(team);
  section.append(el('h2',pick('Takım bağları','Team bonds')));
  bondList=section;boostable=active;
  if(!active.length)section.append(el('p',pick('Aktif bağ yok. Aynı soydan 2 kahraman (güçlü bağlarda 3) toplarsan takım bonusu alırsın.','No active bond. Draft two heroes of one lineage (three for strong bonds) for a team bonus.')));
  else{const list=el('ul');for(const {id,tier,count} of active){const item=el('li',TEAM_BONDS[id].icon+' '+bondName(id,language)+' '+bondCount(id,count)+' · '+bondTextAt(id,count,language));item.dataset.bond=id;list.append(item);}section.append(list);}
  return section;
 }
 const header=el('header',undefined,'combined-header'),heading=el('div');heading.append(el('small','HERO AUCTION'));
 const title=el('h1',pick('Savaş dizilişi','Battle formation'));title.id='combined-preparation-title';title.tabIndex=-1;heading.append(title);const reset=el('button',pick('↺ Sıfırla','↺ Reset'),'combined-reset');reset.type='button';header.append(heading,reset);
 const panel=el('section',undefined,'combined-panel'),content=el('div',undefined,'combined-content'),formationSection=el('section');
 formationSection.className='combined-field';
 const selection=el('div',undefined,'combined-selection'),selectionInfo=el('div'),formationNote=el('p',undefined,'combined-formation-note');
 formationNote.setAttribute('role','status');
 const selectionStats=el('small'),move=el('button',undefined,'combined-move');move.type='button';move.hidden=true;
 selectionInfo.append(formationNote,selectionStats);selection.append(selectionInfo,move);
 const rows={},laneCounts={};for(const lane of ['front','back']){const section=el('section',undefined,'combined-lane');section.dataset.lane=lane;formationSection.append(section);const label=el('div',undefined,'combined-lane-label');label.append(el('span',lane==='front'?pick('Ön saf','Front'):pick('Arka saf','Back')));laneCounts[lane]=el('small');label.append(laneCounts[lane]);section.append(label);rows[lane]=el('div',undefined,'combined-row');rows[lane].dataset.lane=lane;section.append(rows[lane]);}
 const positionHelp=el('details',undefined,'combined-position-help'),positionHelpSummary=el('summary',pick('Yerleşim ve merkez savunması','Positioning and center defense')),centerHelp=el('p',pick('Yer değiştirmek için aynı saftaki iki kahramana sırayla dokun. Yalnızca 2 ön + 3 arka dizilişinde arka safın ortasındaki kahraman savaş başında kalıcı %15 savunma kazanır. Normal şekilde hedef alınabilir; diğer kahramanların ölümü bonusu kaldırmaz.','Tap two heroes in the same row to swap them. Only a 2-front + 3-back formation grants its rear-center hero a permanent 15% starting defense bonus. It can be targeted normally; allied deaths do not remove the bonus.'));centerHelp.id='combined-center-help';positionHelp.append(positionHelpSummary,centerHelp);
 const commanderSection=el('section',undefined,'combined-commanders'),commanderHeading=el('div',undefined,'combined-section-title');commanderHeading.append(el('h2',pick('Komutanını seç','Choose commander')),el('span',undefined,'combined-level'));
 const choices=el('div',undefined,'combined-choices');choices.setAttribute('role','group');choices.setAttribute('aria-label',pick('Komutan seçenekleri','Commander options'));
 const note=el('p',undefined,'combined-commander-note');note.setAttribute('role','status');const styles=el('div',undefined,'combined-styles');styles.setAttribute('role','group');styles.setAttribute('aria-label',pick('Normal beceri seçimi','Normal ability choice'));commanderSection.append(commanderHeading,choices,styles,note);content.append(commanderSection,bondSection(),formationSection,selection,positionHelp);
 const summary=el('section',undefined,'combined-summary');summary.setAttribute('aria-live','polite');
 const details=el('details',undefined,'combined-details'),disclosure=el('summary',pick('Güç ayrıntıları','Stat details')),detailContent=el('div');details.append(disclosure,detailContent);
 commanderSection.append(summary);panel.append(content,details);
 const footer=el('div',undefined,'combined-footer'),status=el('p',undefined,'combined-status');status.setAttribute('role','status');
 const confirm=el('button',pick('Hazırım · Arenaya geç →','Ready · Enter arena →'),'combined-ready');confirm.type='button';
 const retry=el('button',pick('Tekrar dene','Retry'),'combined-retry');retry.type='button';retry.hidden=true;
 const reload=el('a',pick('Güncel maçı yükle','Reload current match'));reload.href=location.href;reload.hidden=true;
 footer.append(status,confirm,retry,reload);root.replaceChildren(header,panel,footer);
 let disposed=false,timer=null,buttons=new Map(),lastBoard='',lastDetails='',lastChoices='',lastSummary='';
 const portraitUrls=new Map(),portraitRequests=new Map();
 function portrait(index,node){
  const fallback=el('span',team[index].name.slice(0,1),'combined-portrait-fallback');node.append(fallback);
  const display=url=>{if(disposed||!url||!node.isConnected)return;const img=el('img',undefined,'combined-portrait');img.alt='';img.onload=()=>{if(node.isConnected){fallback.remove();node.prepend(img);}};img.src=url;};
  if(portraitUrls.has(index)){display(portraitUrls.get(index));return;}
  if(!portraitRequests.has(index))portraitRequests.set(index,Promise.resolve(getPortrait(index)).catch(()=>null).then(url=>{portraitUrls.set(index,url);return url;}));
  void portraitRequests.get(index).then(display);
 }
 const controller=createCombinedPreparationState({matchKey,team,preparation,saveDraft:f=>draft?.save(f),beforeConfirm:()=>draft?.flush(),onLocked:()=>draft?.clear(),onStarted:data=>{if(!disposed){dispose();root.hidden=true;onStarted(data);}},request:async(kind,payload)=>{
  const abort=new AbortController(),timeout=setTimeout(()=>abort.abort(),8000);
  try{const response=await fetcher(kind==='preview'?'/api/battle-auction-commanders':'/api/battle-auction-commander',{method:'POST',cache:'no-store',signal:abort.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,matchKey,matchCommanderSelection:1,...payload,...(kind==='confirm'?{authToken:getAuthToken()}: {})})});const data=await response.json();if(!response.ok&&response.status===409&&['Komutan seçimi başka bir maça ait.','Diziliş başka bir maça ait.','Maç değişti.','Açık artırma tamamlanmadı'].includes(data.error))throw Error('MATCH_CHANGED');if(!response.ok)throw Error(data.error||pick('Hazırlık doğrulanamadı.','Could not verify preparation.'));return data;}finally{clearTimeout(timeout);}
 },onChange:s=>{
  const active=root.contains(doc.activeElement)?doc.activeElement:null;
  const focusClass=active?.classList.contains('combined-hero-pick')?'combined-hero-pick':null;
  const focusedHero=focusClass?active.dataset.heroId:null;
  const unavailable=s.previewPending||!!s.error,option=s.options.find(o=>o.commanderId===s.selected),current=option||s.baseline;
  const frozen=s.busy||!!s.locked||s.uncertain||s.error==='MATCH_CHANGED',centerSlot=preparationCenterSlot(s.formation);
  const boardKey=JSON.stringify([s.formation,s.formationLocked,current,s.baseline,s.selected,s.selectedHeroSlot,unavailable,frozen]);
  if(boardKey!==lastBoard){lastBoard=boardKey;for(const row of Object.values(rows))row.replaceChildren();
   for(const [slot,index]of s.formation.positions.entries()){
    const hero=team[index],lane=s.formation.lanes[slot];
    const card=el('article',undefined,'combined-hero');card.dataset.heroId=hero.id;card.classList.toggle('combined-specialty',s.selected===roleBranch[hero.role]);card.classList.toggle('combined-swap-selected',s.selectedHeroSlot===slot);
    const role=hero.displayRole||hero.role;
    const roleText=role==='marksman'?pick('Okçu','Archer'):role==='mage'?roleNames.energy:roleNames[hero.role];
    const pickHero=el('button',undefined,'combined-hero-pick');pickHero.type='button';pickHero.dataset.slot=slot;pickHero.dataset.heroId=hero.id;pickHero.disabled=frozen||s.formationLocked;pickHero.setAttribute('aria-pressed',String(s.selectedHeroSlot===slot));pickHero.setAttribute('aria-label',hero.name+' · '+(lane==='front'?pick('Ön saf','Front'):pick('Arka saf','Back'))+' · '+(s.selectedHeroSlot===slot?pick('Seçildi. Seçimi kaldır','Selected. Clear selection'):roleText)+(slot===centerSlot?' · '+pick('Merkez: +%15 savunma','Center: +15% defense'):''));
    const imageBox=el('div',undefined,'combined-portrait-box');const badgeRole=el('span',roleText,'combined-hero-role');badgeRole.title=roleText;badgeRole.dataset.role=role;pickHero.append(imageBox,badgeRole,el('strong',hero.name,'combined-hero-name'));
    if(slot===centerSlot){const badge=el('span',pick('⬡ +%15','⬡ +15%'),'combined-center-badge');pickHero.append(badge);pickHero.setAttribute('aria-describedby',centerHelp.id);}
    pickHero.onclick=()=>{controller.selectHero(slot);root.querySelector('.combined-hero-pick[data-hero-id="'+hero.id+'"]')?.focus({preventScroll:true});};
    card.append(pickHero);rows[lane].append(card);portrait(index,imageBox);
   }
   for(const [lane,row]of Object.entries(rows)){const count=row.children.length;row.dataset.count=String(count);laneCounts[lane].textContent=count+' '+pick('kahraman','heroes');if(!count)row.append(el('span',pick('Bu safta kahraman yok','No heroes in this row'),'combined-empty'));}
  }
  const picked=s.selectedHeroSlot===null?null:team[s.formation.positions[s.selectedHeroSlot]];
  reset.disabled=frozen||s.formationLocked;
  formationNote.textContent=s.locked||s.formationLocked?pick('Diziliş kilitlendi.','Formation locked.'):picked?picked.name:pick('Bir kahraman seç','Select a hero');
  const slot=s.selectedHeroSlot,front=slot!==null&&s.formation.lanes[slot]==='front';
  move.hidden=!picked;move.disabled=frozen||s.formationLocked||!picked;
  if(picked){
   move.textContent=front?pick('↓ Arkaya al','↓ Move back'):pick('↑ Öne al','↑ Move forward');
   move.dataset.slot=String(slot);move.setAttribute('aria-label',picked.name+' · '+move.textContent);
   move.onclick=()=>{controller.move(slot,front?'back':'front');root.querySelector('.combined-hero-pick[data-hero-id="'+picked.id+'"]')?.focus({preventScroll:true});};
  }
  const field=picked&&roleField[picked.role],baseUnit=picked&&s.baseline?.heroes.find(h=>h.id===picked.id),unit=picked&&current?.heroes.find(h=>h.id===picked.id);
  selectionStats.textContent=picked&&!unavailable&&unit&&baseUnit?labels[field]+' '+fmt(baseUnit[field])+' → '+fmt(unit[field])+(slot===centerSlot?' · '+pick('+%15 savunma','+15% defense'):''):
   picked?pick('Değerler yenileniyor…','Updating stats…'):s.locked||s.formationLocked?'':pick('Safını değiştir veya aynı saftaki iki karta dokunarak yerlerini değiştir.','Move a hero or tap two cards in the same row to swap them.');
  if(focusedHero!==null)root.querySelector('.'+focusClass+'[data-hero-id="'+focusedHero+'"]')?.focus({preventScroll:true});
  const choiceKey=JSON.stringify(s.options.map(o=>[o.commanderId,o.profile.levels]));
  // Keep choices present during a lane refresh; only values are unavailable.
  if(s.options.length&&choiceKey!==lastChoices){lastChoices=choiceKey;choices.replaceChildren();buttons=new Map();for(const option of s.options){const id=option.commanderId,button=el('button',undefined,'combined-choice'),img=el('img');button.type='button';img.src=portraits[id];img.alt='';img.onerror=()=>{img.hidden=true;};button.append(img,el('strong',names[id]));button.setAttribute('aria-label',names[id]+' · '+pick('Seviye ','Level ')+(option.profile.levels[id]??0));button.onclick=()=>{controller.select(id);buttons.get(id)?.focus({preventScroll:true});};choices.append(button);buttons.set(id,button);}}
  for(const [id,button]of buttons){button.setAttribute('aria-pressed',String(s.selected===id));button.disabled=frozen||unavailable||!!s.seriesCommander&&id!==s.seriesCommander;}
  commanderHeading.querySelector('.combined-level').textContent=option?pick('Seviye ','Level ')+option.profile.levels[s.selected]:'';
  const language=english?'en':'tr',styleKey=JSON.stringify([s.selected,s.normalStyle,frozen]);
  if(styleKey!==lastStyles){lastStyles=styleKey;const refocus=styles.contains(doc.activeElement);styles.replaceChildren();styles.hidden=!s.selected;
   if(s.selected){
    styles.append(el('small',pick('Normal becerini seç','Pick your normal ability')));
    COMMANDER_NORMAL_STYLES[s.selected].forEach((style,index)=>{const button=el('button',undefined,'combined-style');button.type='button';button.setAttribute('aria-pressed',String(s.normalStyle===index));button.disabled=frozen;button.append(el('strong',style[language]),el('span',style[language+'Text']),el('em',commanderStyleRule(s.selected,index,{english})));button.onclick=()=>controller.selectStyle(index);styles.append(button);});
    const own=COMMANDER_BONDS[s.selected];
    styles.append(el('p',commanderTimingText(s.selected,{english})),el('p',TEAM_BONDS[own].icon+' '+pick(bondName(own,language)+' bağın varsa bu komutanla %25 güçlenir.','This commander makes your '+bondName(own,language)+' bond 25% stronger.')));
    const matching=team.some(hero=>roleBranch[hero.role]===s.selected);
    if(!matching){const warning=el('p',{attack:pick('⚠ Takımında savaşçı veya suikastçı yok: normal beceri çok zayıf kalır.','⚠ No fighter or assassin on your team: the normal ability will be very weak.'),defense:pick('⚠ Takımında tank yok: normal beceri çok zayıf kalır.','⚠ No tank on your team: the normal ability will be very weak.'),magic:pick('⚠ Takımında büyücü yok: normal beceri çok az hasar verir. Sersemletme yine çalışır.','⚠ No mage on your team: the normal ability deals very little damage. The stun still works.'),support:pick('⚠ Takımında destek yok: normal beceri çok zayıf kalır.','⚠ No support on your team: the normal ability will be very weak.')}[s.selected],'combined-style-warning');styles.append(warning);}
    if(refocus)styles.querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
   }
   for(const {id,tier,count} of boostable){const item=bondList?.querySelector('[data-bond="'+id+'"]'),boosted=COMMANDER_BONDS[s.selected]===id;if(item){item.textContent=TEAM_BONDS[id].icon+' '+bondName(id,language)+' '+bondCount(id,count)+' · '+bondTextAt(id,count,language,boosted)+(boosted?pick(' · komutan etkisi',' · commander boost'):'');item.classList.toggle('is-boosted',boosted);}}
  }
  note.textContent=!s.selected?pick('Komutan seçilmeden devam edilemez.','Choose a commander before continuing.'):s.seriesCommander&&!s.locked?pick('Komutan seri boyunca aynı kalır.','The commander stays the same for the whole series.'):'';
  note.hidden=!note.textContent;
  const summaryKey=JSON.stringify([option,s.baseline,unavailable,s.error]);
  if(summaryKey!==lastSummary){
   lastSummary=summaryKey;summary.replaceChildren();summary.hidden=!s.selected&&!unavailable;
   if(unavailable){summary.append(el('span',s.error?pick('Değerler doğrulanamadı','Could not verify stats'):pick('Hesaplanıyor…','Calculating…')));}
   else if(option){
    summary.append(el('small',pick('Komutansız → Komutanla','Without → With commander')));
    const list=el('ul',undefined,'combined-comparisons');
    for(const hero of option.heroes.filter(h=>roleBranch[h.role]===s.selected)){
     const base=s.baseline.heroes.find(h=>h.id===hero.id);
     for(const field of hero.role==='support'?['healingRate','healingPower']:[roleField[hero.role]]){
      const row=el('li'),gain=hero[field]-base[field];
      row.append(el('span',hero.name+' · '+labels[field]),el('span',fmt(base[field])+' → '+fmt(hero[field])),el('b',delta(gain)));
      list.append(row);
     }
    }
    if(list.children.length)summary.append(list);else summary.append(el('p',pick('Bu komutandan bonus alan kahraman yok.','No heroes receive this commander’s bonus.')));
   }
  }
  const detailKey=JSON.stringify([current,s.baseline,unavailable]);
  if(detailKey!==lastDetails){lastDetails=detailKey;detailContent.replaceChildren();if(!unavailable&&current){const totals=el('div',undefined,'combined-totals');for(const key of ['attack','defense','maxHp','speed','healingPower'])totals.append(el('span',labels[key]+': '+fmt(s.baseline.totals[key])+' → '+fmt(current.totals[key])));detailContent.append(totals,el('p',pick('Başlangıç değerleri; saf, kredi, komutan ve savaş başı pasifleri dahildir. Yeşil farklar komutansız aynı dizilişe göredir.','Starting stats include formation, credits, commander and starting passives. Changes compare with this formation without a commander.')));const list=el('ul');for(const hero of current.heroes){const base=s.baseline.heroes.find(h=>h.id===hero.id),item=el('li');item.append(el('strong',hero.name));for(const key of ['attack','defense','maxHp','speed','healingPower'])item.append(el('span',labels[key]+': '+fmt(base[key])+' → '+fmt(hero[key])));list.append(item);}detailContent.append(list);if(option){detailContent.append(el('p',pick('Yalnız seçilen komutanın kendi kahraman türlerine geliştirme bonusu uygulanır (en fazla 40 seviye). Diğer dalların seviyeleri korunur; o komutan seçilene kadar bonus vermez. Şifa gücü, eksik can sınırı öncesi tek şifanın miktarıdır. Şifa bonusu orana yüzde puanı ekler; saldırıyı değiştirmez. Komutanın aktif yetenekleri bu başlangıç değerlerine dahil değildir.','Only the selected commander grants upgrade bonuses to its matching hero roles (up to 40 levels). Other branch levels are retained but grant no bonus until their commander is selected. Healing power is one heal before the missing-health limit. The healing bonus adds percentage points to its rate without changing attack. Commander active abilities are not included in starting stats.')));const skills=el('div',undefined,'combined-skills');renderCommanderSkills(skills,option.profile,{english,document:doc});detailContent.append(skills);}}}
  status.textContent=s.error==='MATCH_CHANGED'?pick('Maç değişti. Güncel maçı yükle.','The match changed. Reload the current match.'):s.error?pick('Bağlantı doğrulanamadı. Tekrar dene.','Could not verify the connection. Please retry.'):s.uncertain?pick('Onay sonucu doğrulanıyor.','Verifying confirmation.'):s.locked?pick('✓ Hazırsın. Diğer oyuncu bekleniyor…','✓ Ready. Waiting for the other player…')+' '+s.ready.filter(Boolean).length+'/2':s.busy?pick('Diziliş ve komutan onaylanıyor…','Confirming formation and commander…'):s.formationLocked?pick('Dizilişin onaylı. Komutanını seç.','Your formation is locked. Choose your commander.'):'';
  status.hidden=!status.textContent;confirm.disabled=!s.selected||frozen||unavailable;confirm.setAttribute('aria-disabled',String(!s.selected||frozen||unavailable));confirm.textContent=s.locked?pick('✓ Hazırsın','✓ Ready'):pick('Hazırım · Arenaya geç →','Ready · Enter arena →');retry.hidden=!s.error||s.error==='MATCH_CHANGED';reload.hidden=s.error!=='MATCH_CHANGED';
 }});
 reset.onclick=()=>controller.reset();
 confirm.onclick=()=>void controller.confirm();retry.onclick=()=>void controller.refresh();
 function dispose(){if(disposed)return;disposed=true;controller.destroy();clearInterval(timer);window.removeEventListener('pagehide',dispose);window.removeEventListener('popstate',dispose);}
 window.addEventListener('pagehide',dispose);window.addEventListener('popstate',dispose);
 void controller.refresh();timer=setInterval(()=>void controller.refresh(),1800);title.focus({preventScroll:true});return {destroy:dispose,state:controller};
}
