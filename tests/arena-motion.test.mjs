import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {createArenaFinale,FINALE_TOTAL_MS} from '../public/arena-motion.js';
import {arenaFormation,cameraMatrix,castTiming,createArenaStage} from '../public/arena-stage.js';
import {ABILITY_SPECS,ABILITY_SCENES,abilitySpec,playAbility,playStrike} from '../public/arena-stage-abilities.js';
import {heroSpriteProfile} from '../public/hero-melee-sprites.js';
import {heroAttackSignature,heroAttackTiming} from '../public/hero-attack-effects.js';
import {createArenaSfx,ARENA_SOUND_IDS,ARENA_SOUND_FILES} from '../public/arena-sfx.js';
const roster=JSON.parse(readFileSync(new URL('../battle-roster.json',import.meta.url))).characters;

test('both teams face each other inside the arena for every lane split and screen',()=>{
 for(const [width,height] of [[350,480],[378,525],[378,668],[620,420],[1138,622]])for(let front=0;front<=5;front++){
  const team=Array.from({length:5},(_,i)=>i<front?'front':'back'),[blue,red]=arenaFormation({width,height,lanes:[team,team]});
  blue.forEach((spot,i)=>{
   assert.ok(Math.abs(spot.x+red[i].x-width)<1e-6,'mirrored');assert.ok(spot.x<width/2);assert.ok(spot.x-spot.size*.42>-8&&spot.y<=height-28&&spot.y-spot.size>-2,JSON.stringify([width,height,front,spot]));
   if(spot.lane==='front')for(const other of blue)if(other.lane==='back')assert.ok(spot.x>other.x,'front line stands nearer the enemy');
  });
  for(const lane of ['front','back']){const ys=blue.filter(s=>s.lane===lane).map(s=>s.y).sort((a,b)=>a-b);for(let i=1;i<ys.length;i++)assert.ok(ys[i]-ys[i-1]>20);}
 }
});
test('the camera keeps its focus centred at every zoom',()=>{
 for(const z of [1,1.6,2.35]){const m=cameraMatrix({x:90,y:400,z},{width:378,height:525});assert.ok(Math.abs(90*m.z+m.tx-189)<1e-9);assert.ok(Math.abs(400*m.z+m.ty-262.5)<1e-9);}
});
test('stage contact timing equals the established attack timing',()=>{
 for(const special of [false,true])assert.equal(castTiming(850,{special}).arrival,heroAttackTiming(850,{special}).arrival);
 assert.equal(castTiming(850,{reducedMotion:true}).arrival,0);
});
test('every roster hero has artwork and its own named ability scene that draws to completion',()=>{
 const calls={n:0},gradient={addColorStop(at){assert.ok(at>=0&&at<=1);}};
 const ctx=new Proxy({},{get:(t,k)=>k in t?t[k]:(...args)=>{calls.n++;for(const a of args)if(typeof a==='number')assert.ok(Number.isFinite(a),String(k));return /Gradient/.test(String(k))?gradient:undefined;},set:(t,k,v)=>{if(typeof v==='number')assert.ok(Number.isFinite(v),String(k));t[k]=v;return true;}});
 for(const hero of roster){
  const profile=heroSpriteProfile(hero);assert.ok(profile,hero.name);assert.ok(ABILITY_SPECS[hero.id],hero.name+' scene');
  const spec=abilitySpec(profile);assert.ok(ABILITY_SCENES.includes(spec.scene));
  const mk=(side,x)=>({side,lane:'front',size:100,x,y:300,hx:x,hy:300,profile}),actor=mk(0,120),foes=[mk(1,260),mk(1,330)],effects=[];
  const S={width:378,height:525,quality:2,glow:()=>({}),effect:(life,layer,draw,delay=0)=>{assert.ok(life>0&&Number.isFinite(delay));effects.push(draw);},at:(delay,run)=>{assert.ok(Number.isFinite(delay));run();},spray:o=>{for(const v of Object.values(o))if(typeof v==='number')assert.ok(Number.isFinite(v));},shake(){},chest:t=>({x:t.x,y:t.y-46}),foes:()=>foes,allies:()=>[actor]};
  const friendly=['shield','heal'].includes(hero.active.effect),scene={stage:S,actor,target:friendly?actor:foes[0],targets:friendly?[actor]:foes,spec,arrival:.84,dir:1,friendly,special:true,critical:false,signature:heroAttackSignature(hero,'strike')};
  playAbility(scene);playStrike({...scene,target:foes[0]});assert.ok(effects.length>=4,hero.name);
  calls.n=0;for(const draw of effects)for(const p of [0,.3,.7,.99])draw(ctx,p);assert.ok(calls.n>20,hero.name);
 }
});
test('without a canvas the stage stays inactive and leaves the card arena untouched',()=>{
 const doc={createElement:()=>({setAttribute(){},style:{}}),addEventListener(){},defaultView:{},getElementById:()=>null},stage=createArenaStage({root:{ownerDocument:doc,querySelectorAll:()=>[],classList:{remove(){}},dataset:{}}});
 stage.sync([[],[]]);assert.equal(stage.active,false);assert.equal(stage.cast({}),undefined);assert.equal(stage.finale({}),false);assert.doesNotThrow(()=>{stage.clear();stage.reset();});
});
test('the finale always releases the podium, also when interrupted, and celebrates only a winner',()=>{
 const timers=new Map();let id=0,done=0,won=0;const node=()=>({style:{setProperty(){}},setAttribute(){},append(){},remove(){}});
 const finale=createArenaFinale({arena:{isConnected:true,ownerDocument:{createElement:node},append(){}},setTimer:(f,ms)=>(timers.set(++id,{f,ms}),id),clearTimer:n=>timers.delete(n)});
 const run=()=>{for(const t of [...timers.values()].sort((a,b)=>a.ms-b.ms))t.f();};
 assert.equal(finale.play({winner:0,victory:'ZAFER!',onVictory:()=>won++,onDone:()=>done++}),true);assert.equal(finale.play({winner:0}),false);
 assert.equal(Math.max(...[...timers.values()].map(t=>t.ms)),FINALE_TOTAL_MS);run();assert.equal(done,1);assert.equal(won,1);
 finale.clear();assert.equal(done,1);finale.play({winner:null,onVictory:()=>won++,onDone:()=>done++});finale.clear();assert.equal(done,2);assert.equal(won,1);assert.equal(timers.size,0);
});
test('repeating CSS motion respects reduced motion',()=>{
 const css=readFileSync(new URL('../public/arena-motion.css',import.meta.url),'utf8');
 assert.doesNotMatch(css.replace(/@media\(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/g,''),/infinite/);
});
test('every attack signature has a sound and sound stays optional and muted on request',()=>{
 for(const [role,kind] of [['tank','strike'],['fighter','strike'],['assassin','strike'],['support','strike'],['energy','magic'],['energy','lightning']])assert.ok(ARENA_SOUND_IDS.includes(heroAttackSignature({role},kind)));
 let made=0;class Context{constructor(){made++;}}
 const muted=createArenaSfx({canPlay:()=>false,Context});muted.unlock();assert.equal(muted.play('blade'),false);assert.equal(made,0);
 const none=createArenaSfx({Context:null});none.unlock();assert.equal(none.play('blade'),false);assert.doesNotThrow(()=>none.silence());
});
test('combat samples exist, stay small and vary between repeated hits',async()=>{
 let bytes=0;for(const file of ARENA_SOUND_FILES){const url=new URL('../public/audio/sfx/'+file,import.meta.url);assert.ok(existsSync(url),file);bytes+=statSync(url).size;}assert.ok(bytes<350_000);
 const played=[];let time=0;const node=()=>({connect(){},disconnect(){},gain:{value:0}});
 class Context{state='running';destination={};createDynamicsCompressor=node;createGain=node;decodeAudioData(d){return Promise.resolve(d);}createBufferSource(){const s={playbackRate:{},connect(){},disconnect(){},stop(){},start(){played.push(s.buffer);queueMicrotask(()=>s.onended());}};return s;}}
 const sfx=createArenaSfx({Context,now:()=>time,random:()=>.1,load:async url=>url.split('/').at(-1)});sfx.unlock();await new Promise(r=>setTimeout(r,10));
 for(let i=0;i<3;i++){time+=100;assert.equal(sfx.play('blade'),true);await null;}
 assert.notEqual(played[0],played[1]);assert.notEqual(played[1],played[2]);assert.equal(sfx.play('blade'),false,'same instant is throttled');
});
