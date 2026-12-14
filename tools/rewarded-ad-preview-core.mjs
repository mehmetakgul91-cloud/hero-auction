// This preview adapter is intentionally not part of the game's public bundle.
// onChange observes simulation state, never a live reward or account balance.
export function createRewardedPreview({adBreak,onChange=()=>{},gold=0,limit=5,reward=250,timeout=3500,schedule=setTimeout,cancel=clearTimeout}) {
 let state='idle',attempt=null,serial=0,claimed=0,show=null,timer=null;
 const snapshot=()=>({state,gold,claimed,remaining:limit-claimed,reward});
 const update=(value)=>{state=value;onChange(snapshot())};
 const clear=()=>{if(timer!==null){cancel(timer);timer=null}};
 const end=(id,value)=>{if(attempt!==id)return;clear();attempt=null;show=null;update(value)};
 function request() {
  if(attempt!==null||claimed>=limit)return false;
  const id=++serial;attempt=id;
  let started=false,seen=false,dismissed=false;
  update('checking');
  // adBreakDone handles no-fill. A local deadline handles a blocked script.
  timer=schedule(()=>{if(state==='checking')end(id,'unavailable')},timeout);
  try {adBreak({
   type:'reward',name:'rewarded-gold-preview',
   beforeReward(fn) {if(attempt!==id||state!=='checking'||typeof fn!=='function')return;clear();show=fn;update('offer')},
   beforeAd() {if(attempt===id&&state==='starting'){started=true;clear();update('playing')}},
   adDismissed() {if(attempt===id&&started&&!seen)dismissed=true},
   adViewed() {if(attempt!==id||!started||seen||dismissed)return;seen=true;claimed++;gold+=reward;update('watched')},
   afterAd() {if(attempt===id&&started)end(id,seen?'earned':'skipped')},
   adBreakDone() {if(attempt===id)end(id,seen?'earned':started?'skipped':'unavailable')}
  })} catch {end(id,'unavailable')}
  return true;
 }
 function accept() {
  if(state!=='offer'||!show)return false;
  const id=attempt,fn=show;show=null;update('starting');
  timer=schedule(()=>{if(state==='starting')end(id,'unavailable')},timeout);
  try {fn()} catch {end(id,'unavailable')}
  return true;
 }
 function decline(){if(state!=='offer')return false;end(attempt,'idle');return true}
 function dispose(){clear();attempt=null;show=null;state='idle'}
 return {request,accept,decline,dispose,snapshot};
}

// One instance represents one settled match; one completed view doubles
// exactly the amounts on that result, not the wallet or a separate shop bonus.
export function createMatchDoublePreview({rewards={},onChange=()=>{},...options}) {
 const keys=['gold','dust','diamonds'];
 const base=Object.fromEntries(keys.map(k=>[k,Number.isSafeInteger(rewards[k])&&rewards[k]>0&&rewards[k]<=Number.MAX_SAFE_INTEGER/2?rewards[k]:0]));
 const project=s=>{
  const {gold:unused,reward:internal,...out}=s;
  return {...out,base:{...base},total:Object.fromEntries(keys.map(k=>[k,base[k]*(s.claimed?2:1)]))};
 };
 const ad=createRewardedPreview({...options,gold:0,reward:1,limit:keys.some(k=>base[k]>0)?1:0,onChange:s=>onChange(project(s))});
 return {...ad,snapshot:()=>project(ad.snapshot())};
}

// Demo rolls once per completed shop ad. Never use browser randomness
// or a browser completion as the source of an actual game reward.
export function createShopRewardPreview({onChange=()=>{},random=Math.random,...options}) {
 let seen=0,dust=0,diamonds=0,lastBonus=null;
 const decorate=s=>({...s,dust,diamonds,lastBonus});
 const ad=createRewardedPreview({...options,reward:250,limit:5,onChange:s=>{
  if(s.claimed>seen){
   const roll=random();
   lastBonus=Number.isFinite(roll)&&roll>=0&&roll<.02?'diamond':
    Number.isFinite(roll)&&roll>=.02&&roll<.12?'dust':null;
   if(lastBonus==='diamond')diamonds++;
   if(lastBonus==='dust')dust+=10;
   seen=s.claimed;
  }
  onChange(decorate(s));
 }});
 return {...ad,snapshot:()=>decorate(ad.snapshot())};
}
