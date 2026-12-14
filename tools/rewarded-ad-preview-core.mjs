// This preview adapter is intentionally not part of the game's public bundle.
// onChange observes simulation state, never a live reward or account balance.
export function createRewardedPreview({adBreak,onChange=()=>{},gold=0,limit=5,reward=100,timeout=3500,schedule=setTimeout,cancel=clearTimeout}) {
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

// One instance represents one settled match in the stand-alone preview.
// The original reward is already earned; completion adds only the same amount.
export function createMatchDoublePreview({baseGold, ...options}) {
 const amount=Number.isSafeInteger(baseGold)&&baseGold>0&&baseGold<=Number.MAX_SAFE_INTEGER/2?baseGold:0;
 return createRewardedPreview({...options,gold:amount,reward:amount,limit:amount?1:0});
}
