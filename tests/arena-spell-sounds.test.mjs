import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {createArenaSfx,ARENA_SOUND_FILES} from '../public/arena-sfx.js';

function audioContext(){
 const made=[],param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=kind=>()=>{const n={kind,connect(){},disconnect(){},start(...args){n.started=args;},stop(){},gain:param(),frequency:param(),Q:param(),playbackRate:param()};made.push(n);return n;};
 class Context{state='running';currentTime=0;sampleRate=8000;destination={};createDynamicsCompressor=()=>({connect(){},threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
  createGain=node('gain');createOscillator=node('osc');createBiquadFilter=node('filter');createBufferSource=node('source');
  decodeAudioData(d){return Promise.resolve(d);}}
 return {Context,made};
}

test('spells, heals and shields have several recorded takes, credited',()=>{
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
