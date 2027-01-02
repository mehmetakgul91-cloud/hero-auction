import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {heroSpriteProfile} from '../public/hero-melee-sprites.js';
import {arenaLightProfile,drawCloak,drawHeroLight,heroLightLevel,makeArenaHaze} from '../public/arena-hero-light.js';

const roster=JSON.parse(readFileSync(new URL('../battle-roster.json',import.meta.url))).characters;
const levels={legendary:[.75,1],rare:[.33,.43],advanced:[0,0]};
const actorFor=hero=>{
 const profile=heroSpriteProfile(hero);
 return {profile,light:arenaLightProfile({id:hero.id},profile),role:hero.role,phase:1.27};
};

test('all 50 arena actors use canonical rarity, independent of team, name, credits and stars',()=>{
 const counts={legendary:0,rare:0,advanced:0};
 for(const hero of roster){
  counts[hero.rarity]++;
  const actor=actorFor(hero);
  assert.deepEqual(arenaLightProfile({...hero,name:'Translated',rarity:'common',stars:3,power:150},actor.profile),actor.light);
  for(const side of [0,1]){
   const idle={...actor,side},strike={...idle,cast:{special:true}};
   assert.deepEqual([heroLightLevel(idle,true),heroLightLevel(strike,true)],levels[hero.rarity],hero.name);
   for(const t of [idle,strike]){
    assert.equal(heroLightLevel(t,false),0);
    for(const state of ['dead','dying','stunned'])assert.equal(heroLightLevel({...t,[state]:true},true),0);
   }
  }
  if(hero.rarity==='advanced')assert.equal(actor.light,null);
  else{
   assert.match(actor.light.tint,/^#[0-9a-f]{6}$/i);
   for(const point of actor.light.spots)assert.ok([2,4].includes(point.length)&&point.every(v=>v>=0&&v<=1));
  }
 }
 assert.deepEqual(counts,{legendary:15,rare:28,advanced:7});
 assert.equal(arenaLightProfile({id:'unlisted',rarity:'legendary'},{}),null);
});

test('idle, strike and special layers stay balanced at all detail settings; advanced actors never draw a light',()=>{
 let count=0,depth=0,maxAlpha=0;
 const ctx=new Proxy({getTransform:()=>({a:-2}),save:()=>depth++,restore:()=>{assert.ok(--depth>=0);}},{
  get:(obj,key)=>obj[key]||((...args)=>{count++;for(const v of args)if(typeof v==='number')assert.ok(Number.isFinite(v),key);}),
  set:(obj,key,v)=>{if(key==='globalAlpha'){assert.ok(v>=0&&v<=1);maxAlpha=Math.max(maxAlpha,v);}return true;}
 });
 for(const hero of roster)for(const quality of [0,1,2])for(const cell of [0,1,2,4,5]){
  const actor=Object.freeze({...actorFor(hero),cast:cell?{special:cell>=3}:null});
  const pose=Object.freeze({cell,lift:4,trail:(cell===1||cell===4) ? .72 : 0});
  const level=heroLightLevel(actor,true);
  count=maxAlpha=0;
  for(const front of [false,true]){
   drawHeroLight(ctx,actor,pose,98,1.2,front,level,quality,()=>({}));
   assert.equal(depth,0);
  }
  assert.equal(count>0,hero.rarity!=='advanced',hero.name);
  assert.ok(maxAlpha<=level);
  if(actor.light?.legendary&&cell===0)drawCloak(ctx,actor,98,{sheet:{},cw:384,ch:384},1.2);
  assert.equal(depth,0);
 }
});

test('glow texture allocations are bounded by palette, not number of frames or actors',()=>{
 let made=0;
 const tile=makeArenaHaze({createElement:()=>{made++;return {getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})};}});
 const first=tile('#ff133a');
 for(let i=0;i<200;i++)assert.equal(tile('#ff133a'),first);
 assert.notEqual(tile('#12f2b1'),first);
 assert.equal(made,2);
});
