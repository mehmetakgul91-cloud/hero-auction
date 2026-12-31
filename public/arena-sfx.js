// Combat recordings and layered field effects (see audio/sfx/CREDITS.md).
// Every caller passes its own mute/visibility rule; sound never affects timing.
const SAMPLES=Object.freeze({swing:2,bow:1,rally:1,blade:3,dagger:3,hammer:3,arrow:2,magic:3,lightning:2,light:2,heal:2,shield:2,critical:2,cast:3,charge:1,fall:1,finale:1,victory:1});
export const ARENA_SOUND_IDS=Object.freeze(Object.keys(SAMPLES));
export const ARENA_SOUND_FILES=Object.freeze(ARENA_SOUND_IDS.flatMap(id=>Array.from({length:SAMPLES[id]},(_,i)=>id+'-'+(i+1)+'.mp3')));
// How hard each kind of blow lands: drives the body thump and the crack.
const SPELLS=new Set(['magic','lightning','light']);
const PHYSICAL=new Set(['blade','dagger','hammer','arrow']);
const SWELLS=new Set(['cast','charge']);
const SOUND_VERSION='field-sfx-20270101';
export const IMPACT_WEIGHT=Object.freeze({hammer:1,blade:.78,lightning:.7,critical:1,dagger:.55,magic:.5,light:.45,arrow:.45});
// Where the first real sound in a take begins (seconds). The takes open with
// 30-70 ms of near-silence; played from 0 at contact, the hit lands late.
export function soundStart(buffer,{threshold=.25,lead=.006,max=.15}={}){
 const data=typeof buffer?.getChannelData==='function'?buffer.getChannelData(0):null,rate=buffer?.sampleRate;
 if(!data?.length||!rate)return 0;
 const end=Math.min(data.length,Math.round(rate*.4));let peak=0;
 for(let i=0;i<end;i++)peak=Math.max(peak,Math.abs(data[i]));
 if(!peak)return 0;
 for(let i=0;i<end;i++)if(Math.abs(data[i])>=peak*threshold)return Math.min(max,Math.max(0,i/rate-lead));
 return 0;
}
export function createArenaSfx({canPlay=()=>true,Context=globalThis.AudioContext||globalThis.webkitAudioContext,volume=.8,now=()=>Date.now(),random=Math.random,load=url=>fetch(url).then(r=>{if(!r.ok)throw Error('sound '+r.status);return r.arrayBuffer();})}={}){
 let ctx=null,output=null,opening=true;const last=new Map(),previous=new Map(),buffers=new Map(),starts=new Map(),active=new Set();let noise=null,lastImpact=-1e9;
 function decode(data){return new Promise((resolve,reject)=>{const pending=ctx.decodeAudioData(data,resolve,reject);pending?.then?.(resolve,reject);});}
 function preload(){
  for(const file of ARENA_SOUND_FILES){
   if(buffers.has(file))continue;buffers.set(file,null);
   Promise.resolve().then(()=>load(new URL('./audio/sfx/'+file+'?v='+SOUND_VERSION,import.meta.url).href)).then(decode).then(buffer=>{starts.set(file,/^(cast|charge|swing|bow|rally)-/.test(file)?0:soundStart(buffer));buffers.set(file,buffer);}).catch(()=>buffers.delete(file));
  }
 }
 function unlock(){
  if(!Context||!canPlay())return;
  try{
   if(!ctx){ctx=new Context();const limiter=ctx.createDynamicsCompressor();
    // A gentle limiter: the browser default (ratio 12, 3 ms attack) flattened
    // every hit. A slower attack lets the transient through before it acts.
    for(const [k,v] of [['threshold',-8],['knee',6],['ratio',4],['attack',.012],['release',.14]])if(limiter[k]&&'value' in limiter[k])limiter[k].value=v;output=ctx.createGain();output.gain.value=volume;output.connect(limiter);limiter.connect(ctx.destination);}
   if(ctx.state!=='running')void ctx.resume?.()?.catch?.(()=>{});
   preload();
  }catch{ctx=null;output=null;}
 }
 function play(id,{pitch=1,fitMs=0,delayMs=0}={}){
  if(!SAMPLES[id]||!canPlay()||!ctx)return false;
  if(ctx.state!=='running'){unlock();return false;}
  const time=now();if(time-(last.get(id)??-1e9)<70||active.size>=8)return false;
  // Never repeat the same take twice in a row, and vary its speed slightly.
  const count=SAMPLES[id];let take=1+Math.floor(random()*count);if(count>1&&take===previous.get(id))take=take%count+1;
  const file=id+'-'+take+'.mp3',buffer=buffers.get(file);if(!buffer)return false;
  try{
   const source=ctx.createBufferSource();source.buffer=buffer;source.playbackRate.value=Math.max(pitch*(.95+random()*.1),SWELLS.has(id)&&fitMs>0&&Number.isFinite(buffer.duration)?buffer.duration*1000/fitMs:0);
   source.connect(output);active.add(source);source.onended=()=>{active.delete(source);source.disconnect();};source.start(delayMs>0?ctx.currentTime+delayMs/1000:0,starts.get(file)||0);
   last.set(id,time);previous.set(id,take);return true;
  }catch{return false;}
 }
 // A body thump and a short crack, built in code at the moment of contact and
 // layered under the take, so a blow is felt and not only heard.
 function impact(kind='blade',{strong=false,critical=false}={}){
  if(!canPlay()||!ctx||ctx.state!=='running'||typeof ctx.createOscillator!=='function')return false;
  const time=now();if(time-lastImpact<45||active.size>=10)return false;
  try{
   const w=Math.min(1.35,(IMPACT_WEIGHT[kind]??.6)*(strong?1.15:1)*(critical?1.2:1)),t0=ctx.currentTime,vary=.92+random()*.16;
   const track=node=>{active.add(node);node.onended=()=>{active.delete(node);node.disconnect();};};
   // Thump: a sine that drops in pitch, like a body taking the blow.
   const body=ctx.createOscillator(),bodyGain=ctx.createGain(),decay=.09+.13*w;
   body.type='sine';body.frequency.setValueAtTime((95+70*w)*vary,t0);body.frequency.exponentialRampToValueAtTime(42*vary,t0+decay*.8);
   bodyGain.gain.setValueAtTime(.0001,t0);bodyGain.gain.exponentialRampToValueAtTime(.55*w+.15,t0+.004);bodyGain.gain.exponentialRampToValueAtTime(.0001,t0+decay);
   body.connect(bodyGain);bodyGain.connect(output);track(body);body.start(t0);body.stop(t0+decay+.02);
   // Crack: a few milliseconds of filtered noise for the edge of the hit.
   if(!noise){noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*.12),ctx.sampleRate);const d=noise.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;}
   const crack=ctx.createBufferSource(),band=ctx.createBiquadFilter(),crackGain=ctx.createGain(),snap=.03+.03*w;
   crack.buffer=noise;crack.playbackRate.value=vary;band.type='bandpass';band.frequency.value=(kind==='magic'||kind==='light'?1300:2400)*vary;band.Q.value=.8;
   crackGain.gain.setValueAtTime(.0001,t0);crackGain.gain.exponentialRampToValueAtTime(.35+.3*w,t0+.002);crackGain.gain.exponentialRampToValueAtTime(.0001,t0+snap);
   crack.connect(band);band.connect(crackGain);crackGain.connect(output);track(crack);crack.start(t0,random()*.04,snap+.01);
   lastImpact=time;return true;
  }catch{return false;}
 }
 // One call per contact: a dedicated take, with extra weight on physical criticals only.
 function hit(kind,{special=false,critical=false}={}){
  // Rendered takes only: avoid the distracting runtime-generated thump.
  const played=play(kind,{pitch:special?.88:1});
  if(played&&critical&&PHYSICAL.has(kind))play('critical');
  return played;
 }
 // The swell as a spell leaves the caster; the impact take follows at contact.
 // Only when the bolt travels long enough for the swell to finish first.
 function cast(kind,{arrival=0,special=false}={}){
  if(!SPELLS.has(kind)||!(arrival>=400))return false;
  return play('cast',{pitch:special?.9:1,fitMs:arrival});
 }
 // Start travel cues on the audio clock, not JS timers. Hits still originate
 // only at animation contact. Scheduled sources are tracked by silence().
 function approach(kind,{arrival=0,special=false}={}){
  if(!Number.isFinite(arrival)||arrival<180)return false;
  // Loading or mobile audio unlock may finish after the first animation.
  if(opening&&play('rally'))opening=false;
  if(SPELLS.has(kind))return cast(kind,{arrival,special});
  if(!PHYSICAL.has(kind))return false;
  if(kind==='arrow')return play('bow',{delayMs:Math.max(0,arrival-360)});
  const pitch=kind==='hammer'?.78:kind==='dagger'?1.2:1;
  return play('swing',{pitch,delayMs:Math.max(0,arrival-240/pitch)});
 }
 function silence(){for(const source of active){try{source.stop();}catch{}}active.clear();if(ctx?.state==='running')void ctx.suspend().catch(()=>{});}
 return {unlock,play,impact,hit,cast,approach,silence};
}
