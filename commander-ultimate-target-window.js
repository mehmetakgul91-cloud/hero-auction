export const ULTIMATE_TARGET_WINDOW_MS=3000;
export const ULTIMATE_TARGET_RETRY_MS=10000;
export const ULTIMATE_TARGET_MAX_MISSES=3;

export function createUltimateTargetWindow(){
 let current=null,pausedMs=0;const holds=[]; // At most one cinematic hold per side.
 const retries=[0,0],misses=[0,0],seen=[new Set(),new Set()];
 const heldMs=now=>holds.reduce((sum,h)=>sum+Math.max(0,Math.min(now,h.until)-h.startedAt),0);
 const activeTime=now=>now-pausedMs-heldMs(now)-(current?Math.max(0,Math.min(now,current.deadline)-current.startedAt):0);
 const close=now=>{
  if(!current)return;
  pausedMs+=Math.max(0,Math.min(now,current.deadline)-current.startedAt);
  current=null;
 };
 function expire(now){
  if(!current||now<current.deadline)return;
  const {side,deadline}=current;
  close(deadline);
  misses[side]++;
  if(misses[side]<ULTIMATE_TARGET_MAX_MISSES)retries[side]=activeTime(deadline)+ULTIMATE_TARGET_RETRY_MS;
 }
 function status(side,now){
  expire(now);
  return {ultimateTargetLocked:misses[side]>=ULTIMATE_TARGET_MAX_MISSES,
   ultimateTargetMisses:misses[side],
   ultimateTargetRetryMs:misses[side]>=ULTIMATE_TARGET_MAX_MISSES?0:Math.max(0,retries[side]-activeTime(now))};
 }
 return {
  activeTime,status,
  // Freeze combat time for everyone while the commander is on the field.
  hold(now,ms){holds.push({startedAt:now,until:now+ms});},
  holdRemaining(now){return holds.reduce((left,h)=>Math.max(left,now>=h.startedAt?h.until-now:0),0);},
  view(now){expire(now);return current?{...current}:null;},
  open({side,id,now}){
   const {ultimateTargetLocked,ultimateTargetRetryMs}=status(side,now);
   if(current?.side===side&&current.id===id)return {duplicate:true};
   if(current)throw Error('Bir ulti hedefi zaten seçiliyor.');
   if(seen[side].has(id))throw Error('Bu hedef seçimi sona erdi.');
   if(ultimateTargetLocked)throw Error('Bu maçta ulti deneme hakkın bitti.');
   if(ultimateTargetRetryMs>0)throw Error('Ultiyi yeniden açmak için bekle.');
   seen[side].add(id);
   current={side,id,startedAt:now,deadline:now+ULTIMATE_TARGET_WINDOW_MS};
   return {duplicate:false};
  },
  assertOwner({side,id,now}){
   expire(now);
   if(current?.side!==side||current?.id!==id)throw Error('Ulti hedef seçimi açık değil veya süresi doldu.');
  },
  close
 };
}
