// Short recorded-style combat samples (original, generated for this game).
// Every caller passes its own mute/visibility rule; sound never affects timing.
const SAMPLES=Object.freeze({blade:3,dagger:2,hammer:2,arrow:1,magic:2,lightning:1,light:1,heal:1,shield:1,critical:1,charge:1,fall:1,finale:1,victory:1});
export const ARENA_SOUND_IDS=Object.freeze(Object.keys(SAMPLES));
export const ARENA_SOUND_FILES=Object.freeze(ARENA_SOUND_IDS.flatMap(id=>Array.from({length:SAMPLES[id]},(_,i)=>id+'-'+(i+1)+'.mp3')));
export function createArenaSfx({canPlay=()=>true,Context=globalThis.AudioContext||globalThis.webkitAudioContext,volume=.8,now=()=>Date.now(),random=Math.random,load=url=>fetch(url).then(r=>{if(!r.ok)throw Error('sound '+r.status);return r.arrayBuffer();})}={}){
 let ctx=null,output=null;const last=new Map(),previous=new Map(),buffers=new Map(),active=new Set();
 function decode(data){return new Promise((resolve,reject)=>{const pending=ctx.decodeAudioData(data,resolve,reject);pending?.then?.(resolve,reject);});}
 function preload(){
  for(const file of ARENA_SOUND_FILES){
   if(buffers.has(file))continue;buffers.set(file,null);
   Promise.resolve().then(()=>load(new URL('./audio/sfx/'+file,import.meta.url).href)).then(decode).then(buffer=>buffers.set(file,buffer)).catch(()=>buffers.delete(file));
  }
 }
 function unlock(){
  if(!Context||!canPlay())return;
  try{
   if(!ctx){ctx=new Context();const limiter=ctx.createDynamicsCompressor();output=ctx.createGain();output.gain.value=volume;output.connect(limiter);limiter.connect(ctx.destination);}
   if(ctx.state!=='running')void ctx.resume?.()?.catch?.(()=>{});
   preload();
  }catch{ctx=null;output=null;}
 }
 function play(id,{pitch=1}={}){
  if(!SAMPLES[id]||!canPlay()||!ctx)return false;
  if(ctx.state!=='running'){unlock();return false;}
  const time=now();if(time-(last.get(id)??-1e9)<70||active.size>=8)return false;
  // Never repeat the same take twice in a row, and vary its speed slightly.
  const count=SAMPLES[id];let take=1+Math.floor(random()*count);if(count>1&&take===previous.get(id))take=take%count+1;
  const buffer=buffers.get(id+'-'+take+'.mp3');if(!buffer)return false;
  try{
   const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=pitch*(.95+random()*.1);
   source.connect(output);active.add(source);source.onended=()=>{active.delete(source);source.disconnect();};source.start();
   last.set(id,time);previous.set(id,take);return true;
  }catch{return false;}
 }
 function silence(){for(const source of active){try{source.stop();}catch{}}active.clear();if(ctx?.state==='running')void ctx.suspend().catch(()=>{});}
 return {unlock,play,silence};
}
