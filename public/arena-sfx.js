// Short synthesized combat sounds: no downloads and no licensed samples.
// Every caller passes its own mute/visibility rule; sound never affects timing.
const VOICES={
 blade:[['noise',{type:'highpass',from:2600,to:5200,length:.13,gain:.34}],['tone',{wave:'triangle',from:1650,to:900,length:.16,gain:.10}],['tone',{wave:'sine',from:170,to:80,length:.12,gain:.34}]],
 dagger:[['noise',{type:'highpass',from:4200,to:7000,length:.06,gain:.32}],['noise',{type:'highpass',from:4600,to:7600,length:.06,gain:.30,at:.075}],['tone',{wave:'triangle',from:2300,to:1500,length:.07,gain:.07,at:.075}]],
 hammer:[['tone',{wave:'sine',from:135,to:38,length:.34,gain:.72}],['noise',{type:'lowpass',from:900,to:180,length:.24,gain:.50}],['tone',{wave:'triangle',from:420,to:190,length:.09,gain:.14}]],
 arrow:[['noise',{type:'bandpass',from:1500,to:3600,length:.07,gain:.26}],['tone',{wave:'triangle',from:260,to:120,length:.10,gain:.42,at:.03}],['tone',{wave:'triangle',from:520,to:470,length:.16,gain:.06,at:.04}]],
 magic:[['tone',{wave:'sine',from:330,to:990,length:.20,gain:.20}],['tone',{wave:'triangle',from:1320,to:640,length:.34,gain:.10,at:.05}],['noise',{type:'bandpass',from:3200,to:900,length:.28,gain:.24,at:.04}],['tone',{wave:'sine',from:110,to:62,length:.24,gain:.34}]],
 lightning:[['noise',{type:'highpass',from:5200,to:1400,length:.24,gain:.42}],['tone',{wave:'sawtooth',from:240,to:58,length:.22,gain:.14}],['tone',{wave:'sine',from:90,to:40,length:.30,gain:.42,at:.03}]],
 light:[['tone',{wave:'sine',from:784,to:784,length:.30,gain:.14}],['tone',{wave:'sine',from:1175,to:1175,length:.32,gain:.10,at:.05}],['noise',{type:'highpass',from:5000,to:8000,length:.12,gain:.10}]],
 heal:[['tone',{wave:'sine',from:523,to:523,length:.24,gain:.15}],['tone',{wave:'sine',from:659,to:659,length:.26,gain:.13,at:.08}],['tone',{wave:'sine',from:784,to:784,length:.36,gain:.12,at:.16}]],
 shield:[['tone',{wave:'triangle',from:300,to:440,length:.22,gain:.20}],['tone',{wave:'sine',from:880,to:880,length:.36,gain:.07,at:.04}]],
 critical:[['tone',{wave:'sine',from:92,to:30,length:.42,gain:.62}],['noise',{type:'lowpass',from:2400,to:240,length:.20,gain:.34}]],
 charge:[['noise',{type:'bandpass',from:320,to:2400,length:.42,gain:.20,swell:true}],['tone',{wave:'sine',from:150,to:420,length:.42,gain:.12,swell:true}]],
 fall:[['tone',{wave:'sine',from:120,to:34,length:.40,gain:.50,at:.34}],['noise',{type:'lowpass',from:700,to:130,length:.28,gain:.32,at:.34}]],
 finale:[['tone',{wave:'sine',from:78,to:24,length:1.1,gain:.78}],['noise',{type:'lowpass',from:1800,to:90,length:.9,gain:.44}]],
 victory:[[0,392],[.13,523],[.26,659],[.42,784],[.42,1047]].map(([at,f])=>['tone',{wave:'triangle',from:f,to:f,length:at===.42?.7:.2,gain:.15,at}])
};
export const ARENA_SOUND_IDS=Object.freeze(Object.keys(VOICES));
export function scheduleArenaSound(ctx,output,id,{at=ctx.currentTime,pitch=1}={}){
 const layers=VOICES[id];if(!layers)return 0;
 let end=at;
 for(const [kind,o] of layers){
  const start=at+(o.at||0),stop=start+o.length,gain=ctx.createGain(),peak=o.swell?start+o.length*.8:start+.006;
  gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(o.gain,peak);gain.gain.exponentialRampToValueAtTime(.0001,stop);
  let source,tail=gain;
  if(kind==='tone'){
   source=ctx.createOscillator();source.type=o.wave;
   source.frequency.setValueAtTime(o.from*pitch,start);source.frequency.exponentialRampToValueAtTime(Math.max(20,o.to*pitch),stop);source.connect(gain);
  }else{
   source=ctx.createBufferSource();source.buffer=noiseBuffer(ctx);
   const filter=ctx.createBiquadFilter();filter.type=o.type;filter.Q.value=.8;
   filter.frequency.setValueAtTime(o.from*pitch,start);filter.frequency.exponentialRampToValueAtTime(o.to*pitch,stop);source.connect(filter);filter.connect(gain);
  }
  gain.connect(output);source.onended=()=>{source.disconnect();tail.disconnect();};
  source.start(start);source.stop(stop+.02);end=Math.max(end,stop);
 }
 return end;
}
const noises=new WeakMap();
function noiseBuffer(ctx){
 if(noises.has(ctx))return noises.get(ctx);
 const buffer=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate),data=buffer.getChannelData(0);
 let seed=22222;for(let i=0;i<data.length;i++){seed=(seed*16807)%2147483647;data[i]=seed/1073741823.5-1;}
 noises.set(ctx,buffer);return buffer;
}
export function createArenaSfx({canPlay=()=>true,Context=globalThis.AudioContext||globalThis.webkitAudioContext,volume=.75,now=()=>Date.now()}={}){
 let ctx=null,output=null;const last=new Map(),ends=[];
 function unlock(){
  if(!Context||!canPlay())return;
  try{
   if(!ctx){ctx=new Context();const limiter=ctx.createDynamicsCompressor();output=ctx.createGain();output.gain.value=volume;output.connect(limiter);limiter.connect(ctx.destination);}
   if(ctx.state!=='running')void ctx.resume?.()?.catch?.(()=>{});
  }catch{ctx=null;output=null;}
 }
 function play(id,options={}){
  if(!canPlay()||!ctx)return false;
  if(ctx.state!=='running'){unlock();return false;}
  const time=now();if(time-(last.get(id)??-1e9)<70)return false;
  while(ends.length&&ends[0]<=ctx.currentTime)ends.shift();
  if(ends.length>=8)return false;
  try{const end=scheduleArenaSound(ctx,output,id,{pitch:options.pitch||1});if(!end)return false;last.set(id,time);ends.push(end);ends.sort((a,b)=>a-b);return true;}catch{return false;}
 }
 function silence(){if(ctx?.state==='running')void ctx.suspend().catch(()=>{});ends.length=0;}
 return {unlock,play,silence};
}
