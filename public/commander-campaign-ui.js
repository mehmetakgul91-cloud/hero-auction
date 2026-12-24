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
export function createCommanderCampaignUI({root,load,play,identity}){
 if(!root)return {setCapability(){},refresh(){},reset(){}};
 const doc=root.ownerDocument,list=root.querySelector('[data-campaign-list]'),status=root.querySelector('[data-campaign-status]'),open=root.querySelector('[data-campaign-open]'),panel=root.querySelector('[data-campaign-panel]');
 let available=false,epoch=0,busy=false,expanded=false;
 const getIdentity=()=>identity();
 function reset(){epoch++;busy=false;expanded=false;panel.hidden=true;list.replaceChildren();status.textContent='';open.disabled=false;}
 function setCapability(value){available=value?.version===VERSION&&value.available===true;root.hidden=!available;if(!available)reset();}
 function node(tag,cls,text){const el=doc.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;return el;}
 async function refresh(){
  if(!available||!expanded||busy)return;
  const account=getIdentity(),id=++epoch;
  list.replaceChildren();
  if(account?.type!=='google'){status.textContent='Kalıcı sefer ödülleri için Google hesabınla giriş yap.';return;}
  status.textContent='Sefer yolu yükleniyor…';
  try{
   const data=await load();
   if(id!==epoch||getIdentity()?.token!==account.token)return;
   if(!validCampaignProgress(data))throw Error('Sefer bilgisi doğrulanamadı.');
   status.textContent='Demir Krallık · '+data.stages.reduce((n,s)=>n+s.stars,0)+' / 30 yıldız';
   for(const stage of data.stages){
    const row=node('article','campaign-stage'+(stage.boss?' campaign-boss':'')+(!stage.unlocked?' campaign-locked':''));
    const top=node('div','campaign-topline');
    top.append(node('span','campaign-number',stage.boss?'BOSS 10':String(stage.id).padStart(2,'0')),node('span','campaign-stars','★'.repeat(stage.stars)+'☆'.repeat(3-stage.stars)));
    row.append(top,node('h4','',stage.name),node('p','campaign-sub',difficultyLabels[stage.difficulty]+' · '+roles[stage.commander]+' Sv. '+stage.level));
    const remaining=campaignRemaining(stage);
    row.append(node('p','campaign-reward',stage.stars===3?'Tüm sefer ödülleri alındı':'Kalan sefer ödülü: '+rewardText(remaining)));
    const button=node('button','play-compact-action',!stage.unlocked?'Kilitli':stage.stars?'Tekrar dene':'Savaşa başla →');
    button.type='button';button.disabled=!stage.unlocked;
    button.addEventListener('click',async()=>{
     if(busy||id!==epoch||getIdentity()?.token!==account.token)return;
     busy=true;for(const b of list.querySelectorAll('button'))b.disabled=true;
     try{await play(stage);}finally{busy=false;if(expanded&&getIdentity()?.token===account.token)await refresh();}
    });
    row.append(button);list.append(row);
   }
  }catch(e){if(id===epoch)status.textContent=e.message||'Sefer yüklenemedi.';}
 }
 open.addEventListener('click',()=>{expanded=!expanded;panel.hidden=!expanded;open.setAttribute('aria-expanded',String(expanded));if(expanded)void refresh();else epoch++;});
 return {setCapability,refresh,reset};
}
export function campaignResultCopy(receipt,matchId){
 if(receipt?.version!==VERSION||receipt.matchId!==matchId||!Number.isInteger(receipt.stars)||receipt.stars<0||receipt.stars>3||!Array.isArray(receipt.newStars)||!receipt.rewards||!['gold','magicDust','diamonds'].every(k=>Number.isSafeInteger(receipt.rewards[k])&&receipt.rewards[k]>=0))return null;
 if(receipt.stars===0)return 'Sefer tamamlanmadı; yeniden deneyebilirsin.';
 if(!receipt.newStars.length)return 'Sefer: '+('★'.repeat(receipt.stars))+' · Bu yıldız ödülleri daha önce alındı.';
 return 'Sefer: '+('★'.repeat(receipt.stars))+' · Ek ödül: '+rewardText(receipt.rewards);
}
