// Server-provided progress is the only source of stars, unlocks and awards.
const VERSION='commander-campaign-v1';
const difficultyLabels={easy:'Kolay',medium:'Orta',hard:'Zor'};
const roles={attack:'Saldırı',defense:'Savunma',magic:'Büyücü',support:'Şifacı'};
const rewardText=r=>[r.gold+' altın',r.magicDust+' büyü tozu',...(r.diamonds?[r.diamonds+' elmas']:[])].join(' · ');
export function campaignRemaining(stage){
 return stage.rewards.slice(stage.stars).reduce((total,r)=>({gold:total.gold+r.gold,magicDust:total.magicDust+r.magicDust,diamonds:total.diamonds+r.diamonds}),{gold:0,magicDust:0,diamonds:0});
}
export function validCampaignProgress(value){
 return value?.version===VERSION&&Array.isArray(value.stages)&&value.stages.length===10&&value.stages.every((s,i)=>s.id===i+1&&typeof s.name==='string'&&Object.hasOwn(difficultyLabels,s.difficulty)&&Object.hasOwn(roles,s.commander)&&Number.isInteger(s.level)&&s.level>=0&&s.level<=40&&Number.isInteger(s.stars)&&s.stars>=0&&s.stars<=3&&typeof s.unlocked==='boolean'&&Array.isArray(s.rewards)&&s.rewards.length===3&&s.rewards.every(r=>['gold','magicDust','diamonds'].every(k=>Number.isSafeInteger(r[k])&&r[k]>=0)));
}
export function createCommanderCampaignUI({root,shortcut,navigate,load,play,identity}){
 if(!root)return {setCapability(){},refresh(){},reset(){}};
 const doc=root.ownerDocument,list=root.querySelector('[data-campaign-list]'),status=root.querySelector('[data-campaign-status]'),open=root.querySelector('[data-campaign-open]'),panel=root.querySelector('[data-campaign-panel]');
 const next=root.querySelector('[data-campaign-next]'),nextName=root.querySelector('[data-campaign-next-name]'),continueButton=root.querySelector('[data-campaign-continue]');
 const mapHeader=root.querySelector('[data-campaign-map-header]'),detail=root.querySelector('[data-campaign-detail]'),detailContent=root.querySelector('[data-campaign-detail-content]'),detailPlay=root.querySelector('[data-campaign-detail-play]'),detailClose=root.querySelector('[data-campaign-detail-close]');
 function closeDetail(){if(detail?.open)detail.close();if(detailPlay)detailPlay.onclick=null;}
 detailClose?.addEventListener('click',closeDetail);
 let available=false,epoch=0,busy=false,expanded=false;
 const getIdentity=()=>identity();
 function reset(){epoch++;busy=false;expanded=false;closeDetail();panel.hidden=true;list.replaceChildren();list.hidden=true;if(mapHeader)mapHeader.hidden=true;next.hidden=true;continueButton.onclick=null;status.textContent='';open.disabled=false;open.setAttribute('aria-expanded','false');open.textContent='Seferi oyna →';}
 function setCapability(value){available=value?.version===VERSION&&value.available===true;root.hidden=!available;if(shortcut)shortcut.hidden=!available;if(!available)reset();}
 function node(tag,cls,text){const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 async function refresh(){
  if(!available||!expanded||busy)return;
  const account=getIdentity(),id=++epoch;
  closeDetail();list.replaceChildren();list.hidden=true;if(mapHeader)mapHeader.hidden=true;next.hidden=true;continueButton.onclick=null;
  if(account?.type!=='google'){status.textContent='Kalıcı sefer ödülleri için Google hesabınla giriş yap.';return;}
  status.textContent='Sefer yolu yükleniyor…';
  try{
   const data=await load();
   if(id!==epoch||getIdentity()?.token!==account.token)return;
   if(!validCampaignProgress(data))throw Error('Sefer bilgisi doğrulanamadı.');
   list.hidden=false;if(mapHeader)mapHeader.hidden=false;
   status.textContent='Demir Krallık · '+data.stages.reduce((n,s)=>n+s.stars,0)+' / 30 yıldız';
   const target=data.stages.find(s=>s.unlocked&&s.stars===0)||data.stages.find(s=>s.unlocked&&s.dailyRepeat?.available===true)||data.stages.find(s=>s.unlocked&&s.stars<3);
   async function start(stage){
    if(busy||id!==epoch||getIdentity()?.token!==account.token||!stage.unlocked)return;
    busy=true;continueButton.disabled=true;for(const b of list.querySelectorAll('button'))b.disabled=true;
    try{await play(stage);}finally{busy=false;if(expanded&&getIdentity()?.token===account.token)await refresh();}
   }
   if(target){const repeat=target.stars>0&&target.dailyRepeat?.available===true;
    root.querySelector('[data-campaign-next-label]').textContent=repeat?'BUGÜNKÜ TEKRAR':'SIRADAKİ HEDEF';
    nextName.textContent=target.id+'. Bölüm · '+target.name;continueButton.disabled=false;continueButton.textContent=repeat?'Günlük ödülü oyna →':target.stars?'Yıldızı yükselt →':'Bölüme başla →';continueButton.onclick=()=>start(target);next.hidden=false;}
   for(const stage of data.stages){
    const current=stage.id===target?.id,repeat=stage.dailyRepeat;
    const row=node('article','campaign-stage'+(stage.boss?' campaign-boss':'')+(!stage.unlocked?' campaign-locked':'')+(stage.stars?' campaign-cleared':'')+(current?' campaign-current':''));
    // The coordinates match the route's five switchbacks. Reading and tab
    // order remain numerical even when adjacent rows run right to left.
    const band=Math.floor((stage.id-1)/2),left=(stage.id%2===1)===(band%2===0);
    row.style.setProperty('--stage-x',left?'25%':'75%');
    row.style.setProperty('--stage-y',((86+band*156)/820*100)+'%');
    const button=node('button','campaign-map-node');button.type='button';button.disabled=!stage.unlocked;
    button.setAttribute('aria-label',stage.id+'. Bölüm · '+stage.name+' · '+stage.stars+' yıldız · '+(stage.unlocked?'Açık':'Kilitli'));
    button.dataset.stage=String(stage.id);
    if(current)button.setAttribute('aria-current','step');
    const emblem=node('span','campaign-node-emblem',stage.boss?'♜':!stage.unlocked?'🔒':String(stage.id));
    emblem.setAttribute('aria-hidden','true');
    button.append(emblem,node('span','campaign-node-title',stage.boss?'SON KALE · '+stage.name:stage.name),node('span','campaign-stars','★'.repeat(stage.stars)+'☆'.repeat(3-stage.stars)));
    if(repeat?.available&&stage.unlocked)button.append(node('span','campaign-map-daily','GÜNLÜK ÖDÜL'));
    else if(current)button.append(node('span','campaign-map-current-label','SIRADAKİ'));
    else if(!stage.unlocked)button.append(node('span','campaign-map-lock-label','KİLİTLİ'));
    button.addEventListener('click',()=>{
     if(busy||id!==epoch||getIdentity()?.token!==account.token||!stage.unlocked)return;
     detailContent.replaceChildren(node('span','campaign-kicker',stage.id+'. BÖLÜM'),node('h3','',stage.name));
     detailContent.querySelector('h3').id='campaign-detail-title';
     detailContent.append(node('p','campaign-stars','★'.repeat(stage.stars)+'☆'.repeat(3-stage.stars)),node('p','campaign-sub',difficultyLabels[stage.difficulty]+' · '+roles[stage.commander]+' Sv. '+stage.level));
     detailContent.append(node('p','campaign-reward',stage.stars===3?'Tüm yıldız ödülleri alındı':'Kalan yıldız ödülü: '+rewardText(campaignRemaining(stage))));
     if(stage.stars>0&&validDailyReward(repeat?.reward))detailContent.append(node('p','campaign-repeat',repeat.available?'Günlük tekrar: '+rewardText(repeat.reward):'Günlük ödül 02.00’de yenilenir'));
     detailPlay.textContent=stage.stars?'Tekrar oyna →':'Savaşa başla →';
     detailPlay.onclick=()=>{closeDetail();void start(stage);};
     if(!detail.open)detail.showModal();
    });
    row.append(button);list.append(row);
   }

  }catch(e){if(id===epoch)status.textContent=e.message||'Sefer yüklenemedi.';}
 }
 function setExpanded(value){expanded=value;panel.hidden=!expanded;open.setAttribute('aria-expanded',String(expanded));open.textContent=expanded?'Seferi kapat ↑':'Seferi oyna →';if(expanded)void refresh();else{epoch++;closeDetail();}}
 open.addEventListener('click',()=>setExpanded(!expanded));
 shortcut?.addEventListener('click',()=>{if(!available||!navigate?.())return;setExpanded(true);open.focus({preventScroll:true});root.scrollIntoView({behavior:'instant',block:'start'});});
 return {setCapability,refresh,reset};
}
const validDailyReward=r=>r&&Number.isSafeInteger(r.gold)&&r.gold>0&&Number.isSafeInteger(r.magicDust)&&r.magicDust>0&&r.diamonds===0;
export function campaignResultCopy(receipt,matchId){
 if(receipt?.version!==VERSION||receipt.matchId!==matchId||!Number.isInteger(receipt.stars)||receipt.stars<0||receipt.stars>3||!Array.isArray(receipt.newStars)||!receipt.rewards||!['gold','magicDust','diamonds'].every(k=>Number.isSafeInteger(receipt.rewards[k])&&receipt.rewards[k]>=0))return null;
 if(receipt.stars===0)return 'Sefer tamamlanmadı; yeniden deneyebilirsin.';
 const daily=validDailyReward(receipt.dailyReward)&&/^\d{4}-\d{2}-\d{2}$/.test(receipt.dailyReward.rewardDate)?' · Günlük tekrar ödülü: '+rewardText(receipt.dailyReward):'';
 if(!receipt.newStars.length)return 'Sefer: '+('★'.repeat(receipt.stars))+(daily||' · Bu yıldız ödülleri daha önce alındı.');
 return 'Sefer: '+('★'.repeat(receipt.stars))+' · Ek yıldız ödülü: '+rewardText(receipt.rewards)+daily;
}
// Only the committed, matching receipt may reveal immediate progression.
export function campaignNextStageId(campaign,receipt,matchId){
 if(campaign?.version!==VERSION||!Number.isInteger(campaign.stage)||campaign.stage<1||campaign.stage>=10||receipt?.stage!==campaign.stage||receipt.stars<1||!campaignResultCopy(receipt,matchId))return null;
 return campaign.stage+1;
}

// A button click can only carry a verified settled win through current progress
// and the existing idempotent admission endpoint. No client-supplied reward.
export async function startCampaignNext({post,consent,matchId,stageId,code,token,auth,isCurrent}){
 if(auth?.type!=='google'||!auth.authToken||!auth.user?.sub)throw Error('Google hesabınla yeniden giriş yap.');
 const state=await post('/api/state',{code,token});
 if(!isCurrent())return null;
 if(state.room?.matchId!==matchId||campaignNextStageId(state.room.commanderCampaign,state.room.campaignReceipt,matchId)!==stageId||state.room.botSettlementPending)throw Error('Önceki sefer sonucu henüz kesinleşmedi.');
 const progress=await post('/api/commander-campaign/progress',{});
 if(!isCurrent())return null;
 if(!validCampaignProgress(progress))throw Error('Sefer ilerlemesi doğrulanamadı.');
 const target=progress.stages.find(s=>s.id===stageId&&s.unlocked);
 if(!target)throw Error('Sıradaki bölüm henüz açılmadı.');
 const scope=auth.user.sub+':campaign-next:'+matchId+':'+target.id;
 const terms=await consent.request(scope,target.difficulty);
 if(!terms||!isCurrent())return null;
 const created=await post('/api/bot',{...terms,name:auth.user.name,universe:'mixed',commanderCampaignStage:target.id});
 if(!isCurrent())return null;
 if(created.room?.phase!=='auction'||created.room.commanderCampaign?.version!==VERSION||created.room.commanderCampaign?.stage!==target.id||!created.token||!created.room.code)throw Error('Yeni bölüm doğrulanamadı.');
 consent.complete(scope);
 return {code:created.room.code,token:created.token};
}
