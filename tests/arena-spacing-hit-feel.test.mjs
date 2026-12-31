import test from 'node:test';
import assert from 'node:assert/strict';
import {arenaFormation,footprintPush,FOOTPRINT} from '../public/arena-stage.js';
import {createArenaSfx,soundStart,IMPACT_WEIGHT,ARENA_SOUND_IDS} from '../public/arena-sfx.js';

const apart=(a,b)=>Math.hypot((b.x-a.x)/(FOOTPRINT.x*(a.size+b.size)/2),(b.y-a.y)/(FOOTPRINT.y*(a.size+b.size)/2));

test('fighters standing in formation never need to step aside',()=>{
 for(const [width,height] of [[350,480],[378,525],[378,668],[620,420],[1138,622],[1440,800]])for(let front=0;front<=5;front++){
  const team=Array.from({length:5},(_,i)=>i<front?'front':'back'),all=arenaFormation({width,height,lanes:[team,team]}).flat();
  for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++)assert.deepEqual(footprintPush(all[i],all[j]),[0,0,0,0],JSON.stringify([width,height,front,i,j]));
 }
});
test('two attackers arriving on the same spot split apart instead of stacking',()=>{
 const a={x:200,y:300,size:100,weight:1,key:'0:a'},b={x:200,y:300,size:100,weight:1,key:'0:b'};
 const [ax,ay,bx,by]=footprintPush(a,b);
 assert.equal(ax,0);assert.equal(bx,0);assert.ok(ay<0&&by>0,'split up and down, always the same way');
 assert.ok(apart({...a,x:a.x+ax,y:a.y+ay},{...b,x:b.x+bx,y:b.y+by})>=.999);
 assert.deepEqual(footprintPush(a,b),[ax,ay,bx,by],'stable from frame to frame');
});
test('a running attacker steps around a standing fighter, not through him',()=>{
 const runner={x:200,y:300,size:100,weight:1,key:'0:r'},idle={x:220,y:305,size:100,weight:.25,key:'1:i'};
 const [ax,ay,bx,by]=footprintPush(runner,idle);
 assert.ok(Math.hypot(ax,ay)>Math.hypot(bx,by)*3,'the runner moves most');
 assert.ok(apart({...runner,x:runner.x+ax,y:runner.y+ay},{...idle,x:idle.x+bx,y:idle.y+by})>=.999);
});
test('samples start at their first real sound, so the hit is not late',()=>{
 const rate=8000,data=new Float32Array(rate);for(let i=400;i<800;i++)data[i]=.8;// 50 ms of silence first
 const start=soundStart({sampleRate:rate,getChannelData:()=>data});
 assert.ok(Math.abs(start-(.05-.006))<1e-3,String(start));
 assert.equal(soundStart('not decoded'),0);assert.equal(soundStart({sampleRate:rate,getChannelData:()=>new Float32Array(10)}),0);
});
function audioContext(){
 const made=[],param=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=kind=>()=>{const n={kind,connect(){},disconnect(){},start(...args){n.started=args;},stop(){},gain:param(),frequency:param(),Q:param(),playbackRate:param()};made.push(n);return n;};
 class Context{state='running';currentTime=0;sampleRate=8000;destination={};createDynamicsCompressor=()=>({connect(){},threshold:param(),knee:param(),ratio:param(),attack:param(),release:param()});
  createGain=node('gain');createOscillator=node('osc');createBiquadFilter=node('filter');createBufferSource=node('source');
  createBuffer(c,n){return {getChannelData:()=>new Float32Array(n)};}decodeAudioData(d){return Promise.resolve(d);}}
 return {Context,made};
}
test('every blow gets a punchy impact layer built in code, and mute still wins',async()=>{
 for(const id of ['blade','dagger','hammer','arrow','magic','lightning','light'])assert.ok(IMPACT_WEIGHT[id]>0&&ARENA_SOUND_IDS.includes(id),id);
 const {Context,made}=audioContext();let time=0,allowed=true;
 const sfx=createArenaSfx({Context,canPlay:()=>allowed,now:()=>time,load:async url=>url.split('/').at(-1)});sfx.unlock();await new Promise(r=>setTimeout(r,10));
 assert.equal(sfx.impact('hammer',{critical:true}),true);
 assert.ok(made.some(n=>n.kind==='osc')&&made.some(n=>n.kind==='filter'),'thump and crack');
 assert.equal(sfx.impact('blade'),false,'two impacts in the same instant are merged');
 time+=100;const before=made.filter(n=>n.kind==='osc').length;assert.equal(sfx.hit('blade',{critical:true}),true);
 assert.equal(made.filter(n=>n.kind==='osc').length,before,'a landed blow plays recorded takes only, no synthetic thump');
 const take=made.filter(n=>n.kind==='source').find(n=>n.buffer&&String(n.buffer).startsWith('blade'));assert.ok(take,'the recorded take still plays');
 time+=100;allowed=false;assert.equal(sfx.impact('blade'),false);assert.equal(sfx.hit('blade'),false);
 const old=createArenaSfx({Context:class{state='running';destination={};createDynamicsCompressor(){return {connect(){}};}createGain(){return {connect(){},gain:{}};}}});old.unlock();
 assert.equal(old.impact('blade'),false,'browsers without oscillators stay silent, not broken');
});

test('five in the same lane leave space for each idle sprite, name and both meters',()=>{
 const split=['front','back','back','front','back'];
 for(const [width,height] of [[308,420],[363,519],[378,540],[378,606],[381,704],[418,784],[593,323],[1138,667]]){
  const [unchanged]=arenaFormation({width,height,lanes:[split,split]});
  for(const lane of ['front','back']){
   const five=Array(5).fill(lane);
   const [blue,red]=arenaFormation({width,height,lanes:[five,five]});
   const [left,right]=arenaFormation({width,height,lanes:[split,five]});
   assert.deepEqual(left,unchanged,'a full enemy lane must not shrink a split formation');
   assert.deepEqual(right,red);
   for(const line of [blue,red]){
    let previousEnd=0;
    for(const hero of line){
     assert.ok(hero.size>0&&hero.y-hero.size*1.03>=previousEnd,'even the highest idle caster must clear the previous shield');
     previousEnd=hero.y+26;
     assert.ok(previousEnd<=height,'last shield must stay inside the arena');
    }
   }
  }
 }
});
