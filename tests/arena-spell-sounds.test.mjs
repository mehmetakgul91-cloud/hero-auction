import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createArenaSfx,ARENA_SOUND_FILES} from '../public/arena-sfx.js';

function audioContext(){
 const made=[],param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=kind=>()=>{const n={kind,connect(){},disconnect(){},start(...args){n.started=args;},stop(){},gain:param(),frequency:param(),Q:param(),playbackRate:param()};made.push(n);return n;};
 class Context{async suspend(){this.state='suspended'}state='running';currentTime=0;sampleRate=8000;destination={};createDynamicsCompressor=()=>({connect(){},threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
  createGain=node('gain');createOscillator=node('osc');createBiquadFilter=node('filter');createBufferSource=node('source');
  decodeAudioData(d){return Promise.resolve(d);}}
 return {Context,made};
}

test('spells, heals and shields have multiple field-recorded mixes, credited',()=>{
 const credits=readFileSync(new URL('../public/audio/sfx/CREDITS.md',import.meta.url),'utf8');
 for(const [id,count] of [['magic',3],['lightning',2],['light',2],['heal',2],['shield',2],['cast',3]]){
  for(let i=1;i<=count;i++){
   const file=`${id}-${i}.mp3`;
   assert.ok(ARENA_SOUND_FILES.includes(file),file);
   assert.ok(existsSync(new URL('../public/audio/sfx/'+file,import.meta.url)),file);
   assert.match(credits,new RegExp('\\| '+file.replace('.','\\.')+' \\|'),file+' is credited');
  }
 }
 assert.match(credits,/CC0/);
 assert.match(credits,/376646/);
 for(const file of ARENA_SOUND_FILES)assert.ok(credits.includes('| '+file+' |'),file+' needs a source');
});

test('the cast swell plays only for travelling spells with time to finish before contact',async()=>{
 const {Context,made}=audioContext();let time=0;
 const sfx=createArenaSfx({Context,now:()=>time,random:()=>.1,load:async url=>url.split('/').at(-1)});sfx.unlock();await new Promise(r=>setTimeout(r,10));
 const casts=()=>made.filter(n=>n.kind==='source'&&String(n.buffer).startsWith('cast-')).length;
 for(const kind of ['blade','dagger','hammer','arrow','heal','shield']){time+=100;assert.equal(sfx.cast(kind,{arrival:600}),false,kind);}
 time+=100;assert.equal(sfx.cast('magic',{arrival:250}),false,'too short: the swell would cover the impact');
 assert.equal(sfx.cast('magic',{}),false,'no travel, no swell');
 assert.equal(casts(),0);
 for(const kind of ['magic','lightning','light']){time+=100;assert.equal(sfx.cast(kind,{arrival:600}),true,kind);}
 assert.equal(casts(),3);
 time+=100;assert.equal(sfx.cast('magic',{arrival:840,special:true}),true);
 assert.ok(made.at(-1).playbackRate.value<.95,'special casts swell a little lower');
});

test('all 39 effects load from a versioned URL, and only landed physical criticals add an accent',async()=>{
 const {Context,made}=audioContext();let time=0,allowed=true;const urls=[];
 const sfx=createArenaSfx({Context,canPlay:()=>allowed,now:()=>time,random:()=>.1,load:async url=>{urls.push(url);return url.split('/').at(-1);}});
 sfx.unlock();await new Promise(r=>setTimeout(r,10));
 assert.equal(urls.length,39);assert.ok(urls.every(u=>u.endsWith('?v=skirmish-20270101')));
 const sources=()=>made.filter(n=>n.kind==='source');
 const clear=()=>{for(const n of sources())n.onended?.();time+=100;};
 for(const kind of ['magic','lightning','light','heal','shield','blade','hammer']){
  clear();const before=sources().length;assert.equal(sfx.hit(kind,{special:true,critical:false}),true);
  assert.equal(sources().length-before,1,kind);
 }
 for(const kind of ['magic','lightning','light','heal','shield']){
  clear();const before=sources().length;assert.equal(sfx.hit(kind,{special:true,critical:true}),true);
  assert.equal(sources().length-before,1,kind);
 }
 clear();const before=sources().length;assert.equal(sfx.hit('blade',{critical:true}),true);
 assert.equal(sources().length-before,2);assert.match(String(sources().at(-1).buffer),/^critical-/);
 clear();allowed=false;assert.equal(sfx.hit('blade',{critical:true}),false);assert.equal(sfx.cast('magic',{arrival:600}),false);
});
test('pre-contact swell preserves its beginning and fits available travel time',async()=>{
 const {Context,made}=audioContext();const sampleRate=8000;
 const data=new Float32Array(sampleRate);data.fill(.8,1000,2000);
 const sfx=createArenaSfx({Context,random:()=>.1,load:async()=>({duration:.48,sampleRate,getChannelData:()=>data})});
 sfx.unlock();await new Promise(r=>setTimeout(r,10));
 assert.equal(sfx.cast('magic',{arrival:400}),true);const source=made.at(-1);
 assert.equal(source.started[1],0);assert.ok(source.playbackRate.value>=1.2);
});

test('physical approaches lead contact, play one field opening per arena load and cancel on mute',async()=>{
 const {Context,made}=audioContext();let time=0,enabled=true;
 const sfx=createArenaSfx({Context,canPlay:()=>enabled,now:()=>time,random:()=>.1,load:async url=>url.split('/').at(-1).split('?')[0]});
 assert.equal(sfx.approach('blade',{arrival:600}),false,'locked context cannot consume the opening');
 sfx.unlock();await new Promise(r=>setImmediate(r));
 const sources=()=>made.filter(x=>x.kind==='source');
 assert.equal(sfx.approach('blade',{arrival:0}),false);assert.equal(sources().length,0);
 assert.equal(sfx.approach('blade',{arrival:600}),true);
 assert.deepEqual(sources().map(x=>x.buffer),['rally-1.mp3','swing-1.mp3']);
 assert.equal(sources().at(-1).started[0],.36);
 assert.equal(sfx.hit('blade'),true);assert.equal(sources().at(-1).buffer,'blade-1.mp3');
 time+=1000;assert.equal(sfx.approach('arrow',{arrival:600}),true);
 assert.equal(sources().at(-1).buffer,'bow-1.mp3');assert.equal(sources().at(-1).started[0],.24);
 assert.equal(sources().filter(x=>x.buffer==='rally-1.mp3').length,1);
 time+=1000;sfx.approach('magic',{arrival:600});
 assert.equal(sources().filter(x=>x.buffer==='rally-1.mp3').length,1);
 assert.match(sources().at(-1).buffer,/^cast-/);
 let stopped=0;for(const x of sources())x.stop=()=>{stopped++};
 enabled=false;sfx.silence();assert.equal(stopped,sources().length);
 time+=1000;assert.equal(sfx.approach('hammer',{arrival:600}),false);
});

test('extra field recordings have attribution and no stadium or chant source',()=>{
 const credits=readFileSync(new URL('../public/audio/sfx/CREDITS.md',import.meta.url),'utf8');
 const builder=readFileSync(new URL('../tools/build-arena-field-sfx.py',import.meta.url),'utf8');
 assert.doesNotMatch(builder+credits,/397434|Crowd Cheer/);
 assert.match(credits,/Yap_Audio_Production/);
 for(const id of [218996,219001,219000,219003,384886,384881,534949,534945,534941,448975,501720]){
  assert.ok(credits.includes(String(id))&&builder.includes(String(id)),String(id));
 }
 for(const file of ['rally-1.mp3','blade-4.mp3','shield-3.mp3','critical-2.mp3','finale-1.mp3']){
  const data=readFileSync(new URL('../public/audio/sfx/'+file,import.meta.url));
  assert.ok(data.includes('Yap_Audio_Production')||data.includes(Buffer.from('Yap_Audio_Production','utf16le')),file);
 }
});
